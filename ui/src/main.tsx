import { DockerMuiV5ThemeProvider, DockerMuiV6ThemeProvider } from "@docker/docker-mui-theme";
import { CssBaseline, createTheme, ThemeProvider, useMediaQuery } from "@mui/material";
import { type PropsWithChildren, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

// The browser preview runs without Docker Desktop's injected themes.
function PreviewTheme({ children }: PropsWithChildren) {
  const dark = useMediaQuery("(prefers-color-scheme: dark)");
  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode: dark ? "dark" : "light",
          primary: { main: dark ? "#90b7f6" : "#2a6fe1" },
          ...(dark && { background: { default: "#101823", paper: "#182331" } }),
        },
        typography: {
          fontFamily: '"Segoe UI", "Helvetica Neue", sans-serif',
          button: { textTransform: "none", fontWeight: 600 },
        },
      }),
    [dark],
  );
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}

const DesktopTheme = window.__ddMuiV6Themes
  ? DockerMuiV6ThemeProvider
  : window.__ddMuiV5Themes
    ? DockerMuiV5ThemeProvider
    : PreviewTheme;

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <DesktopTheme>
      <CssBaseline enableColorScheme />
      <App />
    </DesktopTheme>,
  );
