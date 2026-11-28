import React from "react";
import ReactDOM from "react-dom/client";
import { isIos } from "@/infrastructure/ios/ios";
import { App } from "@/app/App";
import "@/styles/global.css";
import "@/styles/print.css";

document.documentElement.classList.toggle("ios", isIos);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
