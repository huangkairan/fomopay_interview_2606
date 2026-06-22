import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function App() {
  return <div className="app">外汇报价引擎启动中</div>;
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
