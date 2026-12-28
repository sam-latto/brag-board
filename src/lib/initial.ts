/** The first letter of a member's name, shown on the profile button. An emoji isn't cut in half. */
export const initial = (name: string) => ([...name][0] ?? '').toUpperCase();
