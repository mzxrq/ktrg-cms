import { useSyncExternalStore } from "react";
import { COMPUTER_QUERY, watchQuery } from "@/lib/screen";

const subscribe = (onChange: () => void) => watchQuery(COMPUTER_QUERY, onChange);

/** Whether this is a computer with a mouse: what is done on the way (navigation, stamps) is handed to the phone. */
export const useComputer = () => useSyncExternalStore(subscribe, () => window.matchMedia(COMPUTER_QUERY).matches, () => false);
