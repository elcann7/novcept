import { Redirect } from "expo-router";

// the old stats grid lives on in the profile
export default function StatsRedirect() {
  return <Redirect href="/profile" />;
}
