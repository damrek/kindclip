export const MENU_REACH_REM = 16.25;

export interface MenuTrigger {
  right: number;
  top: number;
  bottom: number;
}

export interface MenuViewport {
  width: number;
  height: number;
}

export function placeMenu(
  trigger: MenuTrigger,
  viewport: MenuViewport,
  rootFontPx: number,
): string {
  const reach = MENU_REACH_REM * rootFontPx;
  const right = viewport.width - trigger.right;
  const flip = viewport.height - trigger.bottom < reach && trigger.top > reach;
  return flip
    ? `right:${right}px;bottom:${viewport.height - trigger.top + 4}px`
    : `right:${right}px;top:${trigger.bottom + 4}px`;
}
