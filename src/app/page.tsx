import { Dashboard } from "@/components/dashboard";
import { rookieProvider } from "@/lib/data";

export default async function Home() {
  return <Dashboard snapshot={await rookieProvider.getSnapshot()} />;
}
