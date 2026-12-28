/** Id of one dose record: users/{uid}/medicineDoses/{date}_{itemId}_{HHMM}. Pure, so the reminder rules can be unit-tested. */
export const doseId = (date: string, itemId: string, slot: string) => `${date}_${itemId}_${slot.replace(':', '')}`;
