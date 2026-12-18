import { signedIn } from "@/lib/auth";
import Planner from "./planner";
import SignIn from "./sign-in";

export default async function Home() {
  if (await signedIn()) return <Planner />;
  return <SignIn clientId={process.env.GOOGLE_CLIENT_ID} />;
}
