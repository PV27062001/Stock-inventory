/** Screen enter (fade + rise): see .screen-enter in globals.css. Opacity-only on the wrapper so sticky and fixed children are safe. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="screen-enter">{children}</div>;
}
