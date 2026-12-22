import { TextField } from "./TextField";

interface NumberFieldProps { label: string; value: string; decimal: boolean; disabled: boolean; error: string | undefined; onChange: (text: string) => void }

export const NumberField = ({ decimal, ...props }: NumberFieldProps) => <TextField inputMode={decimal ? "decimal" : "numeric"} {...props} />;
