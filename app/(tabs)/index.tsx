import { DesktopHome } from "../../src/home/DesktopHome";
import { PhoneHome } from "../../src/home/PhoneHome";
import { useDesktop } from "../../src/ui/desktop/desktop";

// pc keeps its own home (hover cards, shell panels); the phone has the spotify-style one
export default function HomeScreen() {
  return useDesktop() ? <DesktopHome /> : <PhoneHome />;
}
