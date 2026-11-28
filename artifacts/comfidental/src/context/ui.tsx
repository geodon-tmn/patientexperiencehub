import { createContext, useContext, useState, type ReactNode } from 'react';

interface Ctx {
  whatsappOpen: boolean;
  setWhatsappOpen: (v: boolean) => void;
  prototypeOpen: boolean;
  setPrototypeOpen: (v: boolean) => void;
}
const UiContext = createContext<Ctx | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [prototypeOpen, setPrototypeOpen] = useState(false);
  return (
    <UiContext.Provider value={{ whatsappOpen, setWhatsappOpen, prototypeOpen, setPrototypeOpen }}>
      {children}
    </UiContext.Provider>
  );
}
export function useUi() {
  const c = useContext(UiContext);
  if (!c) throw new Error('useUi outside provider');
  return c;
}
