import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

/** Booking data lives ONLY in React memory. Nothing is persisted or transmitted. */
export interface BookingData {
  type: string | null;
  date: string | null;
  time: string | null;
  name: string;
  phone: string;
}
export const emptyBooking: BookingData = { type: null, date: null, time: null, name: '', phone: '' };

interface Ctx {
  data: BookingData;
  step: number;
  confirmed: BookingData | null;
  update: (p: Partial<BookingData>) => void;
  setStep: (n: number) => void;
  confirm: () => void;
  reset: () => void;
}

const BookingContext = createContext<Ctx | null>(null);

export function BookingProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<BookingData>(emptyBooking);
  const [step, setStep] = useState(1);
  const [confirmed, setConfirmed] = useState<BookingData | null>(null);

  const update = useCallback((p: Partial<BookingData>) => setData((d) => ({ ...d, ...p })), []);
  const reset = useCallback(() => { setData(emptyBooking); setStep(1); setConfirmed(null); }, []);
  const confirm = useCallback(() => {
    setData((d) => { setConfirmed(d); return emptyBooking; });
    setStep(1);
  }, []);

  return (
    <BookingContext.Provider value={{ data, step, confirmed, update, setStep, confirm, reset }}>
      {children}
    </BookingContext.Provider>
  );
}

export function useBooking() {
  const c = useContext(BookingContext);
  if (!c) throw new Error('useBooking must be used within BookingProvider');
  return c;
}
