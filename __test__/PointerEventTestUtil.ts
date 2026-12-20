import { getPointerEvent } from "@masatomakino/fake-mouse-event";

export function createPointerEventWithId(
  type: string,
  eventInitDict: PointerEventInit = {},
  pointerId: number = 1,
): PointerEvent {
  return new PointerEvent(type, {
    ...eventInitDict,
    pointerId,
  });
}

export function createFakePointerEventWithId(
  type: string,
  coords: Parameters<typeof getPointerEvent>[1] = {},
  pointerId: number = 1,
): PointerEvent {
  return getPointerEvent(type, {
    ...coords,
    pointerId,
  }) as unknown as PointerEvent;
}
