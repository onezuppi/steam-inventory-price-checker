import { MantineProvider } from "@mantine/core";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles/index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <MantineProvider
      withGlobalStyles
      withNormalizeCSS
      theme={{
        colorScheme: "dark",
        fontFamily: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
        primaryColor: "gray",
        defaultRadius: 4,
      }}
    >
      <App />
    </MantineProvider>
  </React.StrictMode>,
);
