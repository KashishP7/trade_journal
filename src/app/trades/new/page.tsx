import type { Metadata } from "next";
import TradeForm from "./TradeForm";

export const metadata: Metadata = { title: "Log trade · Gold Journal" };

export default function NewTradePage() {
  return (
    <main>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Log trade</h1>
      <TradeForm />
    </main>
  );
}
