import { useCallback } from "react";
import type { Routine } from "@shared/schemas";
import { changeBoth, changeEveryWeek, changeThisWeek, placeInPlan } from "./planning";
import type { Saved } from "./training";
import { useSavePlan, useWeek } from "./useWeek";
import { addSession, agendaOfPlan, endOf, landingPlace, moveSession, removeSession, type Days, type Place } from "./week";
import { dayName, movedText } from "./weekText";

/** Which week is being changed: the one that is going on, or the one that repeats. */
export type Scope = "this" | "every";
export type WeekEditor = ReturnType<typeof useWeekEditor>;

/** Changing a week by hand. Every change is saved at once, says what it did, and can be undone. */
export function useWeekEditor(wanted: Scope) {
  const { now, sources, week, agenda, hasPlan, nameOf, titleOf } = useWeek();
  const savePlan = useSavePlan();
  // Without a week there is nothing normal to differ from, so the first changes make the week that repeats.
  const scope = hasPlan ? wanted : "every";
  const isThis = scope === "this";
  const days = isThis ? week.days : week.nextWeek;

  const save = useCallback(
    (next: Days, message: string, routines: Saved<Routine>[] = []) => void savePlan((isThis ? changeThisWeek : changeEveryWeek)(sources, next, now, routines), message),
    [isThis, sources, now, savePlan],
  );

  const move = (from: Place, to: Place, everyWeek: boolean) => {
    const next = moveSession(days, from, to);
    const text = movedText(next, landingPlace(days, from, to), nameOf);
    const inPlan = everyWeek ? placeInPlan(week, from) : null;
    if (!inPlan) return save(next, text);
    const everyNext = moveSession(week.nextWeek, inPlan, endOf(to.day));
    // The normal week can have the routine on that day already, or no room for it.
    if (everyNext === week.nextWeek) return save(next, `${text} This week only, because your normal ${dayName(to.day)} cannot take it.`);
    void savePlan(changeBoth(sources, next, everyNext, now), `${text} This is now so every week.`);
  };

  const add = useCallback(
    (routineId: string, to: Place, made?: Saved<Routine>) => save(addSession(days, routineId, to.day, to.index), `${made?.name ?? nameOf(routineId)} added to ${dayName(to.day)}`, made && [made]),
    [days, nameOf, save],
  );

  const remove = (place: Place) => {
    const name = nameOf(days[place.day]?.[place.index] ?? "");
    save(removeSession(days, place), isThis ? `${name} left out this week` : `${name} removed from ${dayName(place.day)}`);
  };

  /** Only a session that is on the same day in the normal week can move there too. */
  const canRepeat = (place: Place) => isThis && placeInPlan(week, place) !== null;

  return { scope, now, sources, week, hasPlan, days, agenda: isThis ? agenda : agendaOfPlan(days), nameOf, titleOf, move, add, remove, canRepeat, savePlan };
}
