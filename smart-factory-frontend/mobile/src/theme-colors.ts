/** Colours over the opening artwork. It is always dark, in light and dark appearance. */
export const openingTheme = {
  ink: "#0C1322",
  accent: "#FF8C42",
  onAccent: "#20140C",
  text: "#FFF9F3",
  soft: "#DDE3EC",
};
export type OpeningTheme = typeof openingTheme;

// The same values as the web workspace tokens. Text pairs keep at least 4.5:1.
export const light = {
  canvas: "#F3F6FB",
  surface: "#FFFFFF",
  text: "#17233A",
  muted: "#52637A",
  border: "#CBD5E1",
  brand: "#C2410C",
  onBrand: "#FFFFFF",
  brandSoft: "#B3400F",
};
export type Palette = typeof light;
export const dark: Palette = {
  canvas: "#0A0E27",
  surface: "#111D3D",
  text: "#E8ECF1",
  muted: "#A3B3C7",
  border: "#30415E",
  brand: "#FF8C42",
  onBrand: "#0A0E27",
  brandSoft: "#FDBA8C",
};
