// Plugged+ purchases.
//
// RevenueCat (`react-native-purchases`) needs a native build and is not
// installed — importing it would break the Expo Go bundle. Until it is
// added, every call here is a safe no-op that reports "not subscribed".
// When shipping: `npx expo install react-native-purchases`, then replace
// the bodies below with the real Purchases calls.

export type PlusPlan = "monthly" | "annual";

export const PLUS_PRICING: Record<PlusPlan, { price: string; per: string; note?: string }> = {
  monthly: { price: "$9.99", per: "/mo" },
  annual: { price: "$89.99", per: "/yr", note: "$7.49/mo · save 25%" },
};

/** True when real purchases are wired up. Screens use it to explain why a purchase can't go through. */
export const PURCHASES_AVAILABLE = false;

export async function initPurchases(): Promise<void> {
  if (__DEV__) console.log("[RC] purchases not configured — stubbed");
}

export async function checkPlusEntitlement(): Promise<boolean> {
  return false;
}

export async function purchasePlus(_plan: PlusPlan): Promise<boolean> {
  if (__DEV__) console.log("[RC] purchase stubbed");
  return false;
}

export async function restorePurchases(): Promise<boolean> {
  return false;
}
