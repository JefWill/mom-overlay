import { useEffect } from "react";
import {
  fetchAppConfig,
  fetchGsiSnapshot,
  fetchTemplatesDiagnostics,
  fetchVisionRois,
  fetchWindowState,
  subscribeOverlayEvents,
  triggerVisionScan,
} from "@/lib/tauri";
import { useOverlayStore } from "@/store/useOverlayStore";
import { HudShell } from "@/components/HudShell";
import { RunAdvisorTab } from "@/components/tabs/RunAdvisorTab";
import { ShopRngTab } from "@/components/tabs/ShopRngTab";
import { StrangeExchangeTab } from "@/components/tabs/StrangeExchangeTab";
import { BossMinigamesTab } from "@/components/tabs/BossMinigamesTab";
import { SettingsCalibrationTab } from "@/components/tabs/SettingsCalibrationTab";

export default function App() {
  const {
    activeTab,
    windowState,
    rois,
    setWindowState,
    setConfig,
    setGsi,
    setRois,
    setTemplatesDiagnostics,
    setActiveTab,
    setLastVisionScan,
  } = useOverlayStore();

  useEffect(() => {
    let mounted = true;
    fetchWindowState().then((s) => mounted && setWindowState(s));
    fetchAppConfig().then((c) => mounted && setConfig(c));
    fetchGsiSnapshot().then((snap) => mounted && setGsi(snap));
    fetchVisionRois().then((loaded) => mounted && loaded.length > 0 && setRois(loaded));
    fetchTemplatesDiagnostics().then((diag) => mounted && setTemplatesDiagnostics(diag));

    let unlisten = () => {};
    subscribeOverlayEvents({
      onGsiUpdate: (snap) => setGsi(snap),
      onModeChanged: (next) => setWindowState(next),
      onVisibilityChanged: (visible) =>
        setWindowState({ ...useOverlayStore.getState().windowState, visible }),
      onVisionScanCompleted: (result) => {
        setLastVisionScan(result);
        setActiveTab("shop");
      },
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      mounted = false;
      unlisten();
    };
  }, [
    setActiveTab,
    setConfig,
    setGsi,
    setLastVisionScan,
    setRois,
    setTemplatesDiagnostics,
    setWindowState,
  ]);

  const handleManualVisionTrigger = async () => {
    const result = await triggerVisionScan(rois);
    setLastVisionScan(result);
    setActiveTab("shop");
  };

  if (!windowState.visible) {
    return null;
  }

  return (
    <HudShell onTriggerVision={handleManualVisionTrigger}>
      {activeTab === "advisor" && <RunAdvisorTab />}
      {activeTab === "shop" && <ShopRngTab />}
      {activeTab === "exchange" && <StrangeExchangeTab />}
      {activeTab === "boss" && <BossMinigamesTab />}
      {activeTab === "settings" && <SettingsCalibrationTab />}
    </HudShell>
  );
}
