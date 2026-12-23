import { useState } from "react";

interface StepperProps { label: string; value: string; canDecrease: boolean; canIncrease: boolean; onStep: (direction: 1 | -1) => Promise<void> }

/** Wert mit − und +; jeder Tipp speichert sofort, auch schnelle hintereinander. */
export function Stepper({ label, value, canDecrease, canIncrease, onStep }: StepperProps) {
  const [failed, setFailed] = useState(false);
  const step = (direction: 1 | -1) => void onStep(direction).then(() => setFailed(false), () => setFailed(true));
  return (
    <>
      <div className="stepper" role="group" aria-label={label}>
        <button className="outlined" aria-label={`${label} verringern`} disabled={!canDecrease} onClick={() => step(-1)}>−</button>
        <output>{value}</output>
        <button className="outlined" aria-label={`${label} erhöhen`} disabled={!canIncrease} onClick={() => step(1)}>+</button>
      </div>
      {failed && <p className="error" role="alert">Das hat nicht geklappt. Bitte noch einmal versuchen.</p>}
    </>
  );
}
