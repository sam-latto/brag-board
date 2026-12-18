export function initial(name: string): string {
  return name.slice(0, 1).toUpperCase();
}

/** A round badge with a member's initial. Decorative: the name is always shown next to it. */
export function Avatar({ name }: { name: string }) {
  return (
    <span className="av" aria-hidden="true">
      {initial(name)}
    </span>
  );
}
