import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  finish,
  start,
  register,
  registeredDestination,
  registrationReturn,
} from "./src/signin";
import { queue, redirect } from "./src/config";
import {
  actionLabel,
  complete,
  detail,
  done,
  keyOf,
  list,
  pageSize,
  SessionExpired,
  signOut,
  validKey,
  type Detail,
  type Item,
} from "./src/api";

import BrandLockup from "./src/BrandLockup";
import { openDemo } from "./src/demo";
import Opening, {
  OpeningAside,
  OpeningButton,
  OpeningLink,
} from "./src/Opening";
import { OperatorRecords } from "./src/OperatorRecords";
import { openingTheme, usePalette } from "./src/theme";
import {
  ActionButton,
  BackLink,
  Body,
  Card,
  Heading,
  Notice,
  RecordRow,
  styles,
  TabBar,
  type Tab,
} from "./src/ui";

const accountLinks = [
  {
    label: "Recover account",
    url: "https://portal.onesa.eu/account/security",
  },
  { label: "Delete account", url: "https://portal.onesa.eu/account/delete" },
  { label: "Privacy", url: "https://onesa.eu/en/privacy" },
];

export default function App() {
  const { colors, isDark } = usePalette();
  const [tab, setTab] = useState<Tab>("actions");
  const [pendingTier, setPendingTier] = useState<"user" | "admin" | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [destination, setDestination] = useState<string | null>(null);
  const [rows, setRows] = useState<Item[]>([]);
  const [listed, setListed] = useState(false);
  const [record, setRecord] = useState<Detail | null>(null);
  const [outcome, setOutcome] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const submitting = useRef(false);
  const safeError = (e: unknown) =>
    setInfo(e instanceof Error ? e.message : "Please try again.");
  function fail(e: unknown) {
    if (e instanceof SessionExpired) {
      setToken(null);
      setRows([]);
      setRecord(null);
    }
    safeError(e);
  }
  const resumingRegistration = useRef(false);
  const registrationBrowser = useRef<{ returned: boolean } | null>(null);
  async function receive(url: string) {
    try {
      if (url === registrationReturn) {
        if (registrationBrowser.current) {
          registrationBrowser.current.returned = true;
          return;
        }
        if (resumingRegistration.current) return;
        resumingRegistration.current = true;
        try {
          const requested = await registeredDestination();
          if (requested === undefined) return;
          const target = requested && validKey(requested) ? requested : null;
          setDestination(target);
          const callback = await start(target);
          if (callback) await receive(callback);
        } finally {
          resumingRegistration.current = false;
        }
      } else if (url.startsWith(redirect + "?")) {
        const result = await finish(url);
        if (result) {
          setDestination(result.destination);
          setPendingTier(
            result.accessPending
              ? result.administrator
                ? "admin"
                : "user"
              : null,
          );
          setToken(result.session);
          setTab("actions");
          setInfo("");
        }
      } else {
        const parsed = new URL(url);
        const key = parsed.pathname.slice(1);
        if (
          parsed.protocol === new URL(redirect).protocol &&
          parsed.host === "record" &&
          validKey(key)
        ) {
          setDestination(key);
          setTab("actions");
          setRecord(null);
          setOutcome("");
          setInfo("");
        }
      }
    } catch (e) {
      safeError(e);
    }
  }
  useEffect(() => {
    const sub = Linking.addEventListener("url", (e) => {
      void receive(e.url);
    });
    Linking.getInitialURL()
      .then((url) => {
        if (url) void receive(url);
      })
      .catch(safeError);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!token || pendingTier) return;
    let active = true;
    setBusy(true);
    setInfo("");
    setRecord(null);
    setRows([]);
    setListed(false);
    const load = async () => {
      if (destination) {
        const result = await detail(token, destination);
        if (active) setRecord(result);
      } else {
        const result = await list(token);
        if (active) {
          setRows(result);
          setListed(true);
        }
      }
    };
    load()
      .catch((e) => {
        if (active) fail(e);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [token, destination, refresh, pendingTier]);
  function closeRecord() {
    setDestination(null);
    setOutcome("");
  }
  // On Android the back button closes an open record before it leaves the app.
  useEffect(() => {
    if (!token || pendingTier || tab !== "actions" || !destination) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      closeRecord();
      return true;
    });
    return () => back.remove();
  }, [token, pendingTier, tab, destination]);
  async function login() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setInfo("");
    try {
      const url = await start(destination);
      if (url) await receive(url);
    } catch (e) {
      safeError(e);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function signUp(audience: "user" | "admin") {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setInfo("");
    const opening = { returned: false };
    registrationBrowser.current = opening;
    try {
      const url = await register(destination, audience);
      // The second browser flow can start once registration closes.
      registrationBrowser.current = null;
      if (url || opening.returned) await receive(registrationReturn);
    } catch (e) {
      fail(e);
    } finally {
      if (registrationBrowser.current === opening)
        registrationBrowser.current = null;
      submitting.current = false;
      setBusy(false);
    }
  }
  async function save() {
    if (!token || !record || !outcome.trim() || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      await complete(token, record.item, outcome.trim());
      setOutcome("");
      setRefresh((r) => r + 1);
    } catch (e) {
      fail(e);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function logout() {
    if (!token) return;
    setToken(null);
    setDestination(null);
    setOutcome("");
    setRecord(null);
    setRows([]);
    setInfo("");
    try {
      await signOut(token);
    } catch {
      setInfo("Signed out on this device. The server session will expire.");
    }
  }
  const openLink = (url: string) => {
    Linking.openURL(url).catch(() =>
      setInfo("This page could not be opened. Please try again."),
    );
  };
  if (!token)
    return (
      <SafeAreaProvider>
        <Opening
          art={require("./assets/opening.jpg")}
          theme={openingTheme}
          lockup={
            <BrandLockup
              colors={{ text: openingTheme.text, brandSoft: "#FDBA8C" }}
              size={30}
            />
          }
          title="Your factory, in sharp focus."
          lead={
            destination
              ? "Sign in to open the selected record."
              : "Follow-up actions and equipment readings, right in your hand."
          }
          note="For your own site, a Factory administrator approves your access before any equipment is shown."
          links={
            <>
              <OpeningLink
                theme={openingTheme}
                role="button"
                disabled={busy}
                onPress={() => void signUp("admin")}
              >
                Request administrator access
              </OpeningLink>
              {accountLinks.map(({ label, url }) => (
                <OpeningLink
                  key={label}
                  theme={openingTheme}
                  onPress={() => openLink(url)}
                >
                  {label}
                </OpeningLink>
              ))}
            </>
          }
        >
          {!!info && (
            <Text
              accessibilityLiveRegion="polite"
              style={[
                styles.body,
                { color: openingTheme.text, fontWeight: "600" },
              ]}
            >
              {info}
            </Text>
          )}
          <OpeningButton
            theme={openingTheme}
            disabled={busy}
            busy={busy}
            onPress={() => void login()}
          >
            {busy ? "Contacting Onesa…" : "Sign in"}
          </OpeningButton>
          <OpeningButton
            theme={openingTheme}
            kind="secondary"
            disabled={busy}
            onPress={() => void signUp("user")}
          >
            Create account
          </OpeningButton>
          <OpeningAside
            theme={openingTheme}
            title="Look around first"
            hint="Demo with sample data. No account needed."
            onPress={() =>
              void openDemo((url) => Linking.openURL(url), Alert.alert)
            }
          />
        </Opening>
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <SafeAreaView
        edges={["top", "left", "right"]}
        style={{ flex: 1, backgroundColor: colors.canvas }}
      >
        <KeyboardAvoidingView
          // Android draws the keyboard over the page. On iPhone the ScrollView makes room itself.
          behavior="padding"
          enabled={Platform.OS === "android"}
          style={{ flex: 1 }}
        >
          <ScrollView
            // A new screen starts at its top.
            key={tab + (destination ?? "")}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 14,
              paddingBottom: 32,
              gap: 16,
              maxWidth: 720,
              width: "100%",
              alignSelf: "center",
            }}
          >
            <BrandLockup colors={colors} />
            {!!info && <Notice colors={colors}>{info}</Notice>}
            {pendingTier ? (
              <>
                <Heading colors={colors} level="title">
                  Waiting for approval
                </Heading>
                <Card colors={colors}>
                  <Body colors={colors}>
                    {pendingTier === "admin"
                      ? "You’re signed in with an administrator account."
                      : "You’re signed in."}
                  </Body>
                  <Body colors={colors}>
                    A Factory administrator must approve access to this factory
                    before its records are available.
                  </Body>
                  <Body colors={colors} muted>
                    Once you are approved, sign out and sign in again to open
                    your records.
                  </Body>
                </Card>
                <ActionButton colors={colors} onPress={() => void logout()}>
                  Sign out
                </ActionButton>
                {accountLinks.map(({ label, url }) => (
                  <ActionButton
                    key={label}
                    colors={colors}
                    secondary
                    onPress={() => openLink(url)}
                  >
                    {label}
                  </ActionButton>
                ))}
              </>
            ) : tab === "telemetry" ? (
              <OperatorRecords
                session={token}
                colors={colors}
                onExpired={fail}
              />
            ) : tab === "account" ? (
              <>
                <Heading colors={colors} level="title">
                  Your account
                </Heading>
                <Body colors={colors} muted>
                  You’re signed in with your Onesa account. These pages open in
                  your browser.
                </Body>
                {accountLinks.map(({ label, url }) => (
                  <ActionButton
                    key={label}
                    colors={colors}
                    secondary
                    onPress={() => openLink(url)}
                  >
                    {label}
                  </ActionButton>
                ))}
                <ActionButton
                  colors={colors}
                  disabled={busy}
                  onPress={() => void logout()}
                >
                  Sign out
                </ActionButton>
              </>
            ) : (
              <>
                {destination ? (
                  <BackLink colors={colors} onPress={closeRecord}>
                    {"Back to " + queue.toLowerCase()}
                  </BackLink>
                ) : null}
                <Heading colors={colors} level="title">
                  {destination
                    ? (record?.item.title ?? "Incident action")
                    : queue}
                </Heading>
                {!destination && (
                  <Body colors={colors} muted>
                    Open follow-up actions, the earliest due date first.
                  </Body>
                )}
                {busy && (
                  <ActivityIndicator
                    accessibilityLabel="Loading"
                    color={colors.brand}
                    style={{ paddingVertical: 24 }}
                  />
                )}
                {!destination &&
                  rows.map((row) => (
                    <RecordRow
                      key={keyOf(row)}
                      colors={colors}
                      title={row.title}
                      note={row.summary}
                      onPress={() => {
                        setRecord(null);
                        setDestination(keyOf(row));
                        setOutcome("");
                      }}
                    />
                  ))}
                {!destination && rows.length === pageSize && (
                  <Body colors={colors} muted small>
                    {`Showing the first ${pageSize} open actions. Open Onesa Factory on the web to see the rest.`}
                  </Body>
                )}
                {!busy && !info && (destination ? !record : !listed) && (
                  <Card colors={colors}>
                    <Body colors={colors}>
                      {destination
                        ? "This action could not be loaded. Refresh to try again."
                        : "Your actions could not be loaded. Refresh to try again."}
                    </Body>
                  </Card>
                )}
                {!destination && !busy && listed && !rows.length && (
                  <Card colors={colors}>
                    <Body colors={colors}>
                      No open actions. New ones appear here when an incident
                      needs follow-up.
                    </Body>
                  </Card>
                )}
                {destination && record && (
                  <>
                    <Body colors={colors} muted>
                      {record.item.summary}
                    </Body>
                    {!done(record.item) && (
                      <Card colors={colors}>
                        <Heading colors={colors}>Observed outcome</Heading>
                        <Body colors={colors} muted small>
                          Describe what you found and what you did. It is saved
                          with this action.
                        </Body>
                        <TextInput
                          accessibilityLabel="Observed outcome"
                          style={[
                            styles.input,
                            {
                              color: colors.text,
                              backgroundColor: colors.canvas,
                              borderColor: colors.muted,
                            },
                          ]}
                          selectionColor={colors.brand}
                          value={outcome}
                          onChangeText={setOutcome}
                          multiline
                          // The page scrolls with the text on iPhone, so the line being written stays in view.
                          scrollEnabled={false}
                          maxLength={1000}
                        />
                        <ActionButton
                          colors={colors}
                          disabled={busy || !outcome.trim()}
                          onPress={() =>
                            Alert.alert(actionLabel, record.item.title, [
                              { text: "Cancel", style: "cancel" },
                              { text: "Confirm", onPress: () => void save() },
                            ])
                          }
                        >
                          {actionLabel}
                        </ActionButton>
                      </Card>
                    )}
                    <Card colors={colors}>
                      <Heading colors={colors}>
                        Actions on this incident
                      </Heading>
                      {record.history.map((entry, i) => (
                        <View
                          key={i}
                          style={
                            i > 0 && {
                              borderTopWidth: 1,
                              borderColor: colors.border,
                              paddingTop: 12,
                            }
                          }
                        >
                          <Body colors={colors}>{entry}</Body>
                        </View>
                      ))}
                    </Card>
                  </>
                )}
                <ActionButton
                  colors={colors}
                  secondary
                  disabled={busy}
                  onPress={() => setRefresh((n) => n + 1)}
                >
                  Refresh
                </ActionButton>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
        {!pendingTier && (
          <SafeAreaView
            edges={["bottom"]}
            style={{ backgroundColor: colors.surface }}
          >
            <TabBar
              colors={colors}
              current={tab}
              onSelect={(next) => {
                // The current tab again returns to its list, unless an outcome is being written.
                if (next === tab && next === "actions" && !outcome.trim())
                  closeRecord();
                setInfo("");
                setTab(next);
              }}
            />
          </SafeAreaView>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
