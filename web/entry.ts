import { mountOrdinaryLifeWorkbench } from "../src/ui/workbench.ts";

const mount = document.getElementById("ordinary-life-lab");
if (mount) {
  void mountOrdinaryLifeWorkbench({ root: mount, dataBaseUrl: "./packs" });
}
