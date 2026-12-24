import { useColorScheme } from "react-native";
import { dark, light, type Palette } from "./theme-colors";

export { openingTheme, type OpeningTheme, type Palette } from "./theme-colors";

export function usePalette(): { colors: Palette; isDark: boolean } {
  const isDark = useColorScheme() === "dark";
  return { colors: isDark ? dark : light, isDark };
}
