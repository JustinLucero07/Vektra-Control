import { Isotipo } from "./Logo";

export function FullScreenLoader() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg">
      <div className="flex flex-col items-center gap-5">
        <Isotipo className="h-10 animate-pulse" />
        <div className="h-0.5 w-24 overflow-hidden rounded-full bg-surface-3">
          <div className="brand-gradient h-full w-1/2 animate-[loader_1.1s_ease-in-out_infinite] rounded-full" />
        </div>
      </div>
    </div>
  );
}
