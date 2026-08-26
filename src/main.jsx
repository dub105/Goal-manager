import React from "react";
import ReactDOM from "react-dom/client";
import "./storage.js";
import AuthGate from "./AuthGate.jsx";
import GoalChart from "./GoalChart.jsx";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AuthGate>
      <GoalChart />
    </AuthGate>
  </React.StrictMode>
);
