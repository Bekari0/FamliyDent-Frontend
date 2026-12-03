import { LazyMotion, MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <LazyMotion features={() => import("./lib/motion-features").then(module => module.default)} strict>
        <App />
      </LazyMotion>
    </MotionConfig>
  </StrictMode>,
);
