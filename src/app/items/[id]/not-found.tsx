import { Suspense } from "react";
import { ItemNotFound } from "../item-not-found";

// The screen reads the session cookie for its nav, which is request data: it streams behind a boundary.
export default function NotFound() {
  return (
    <Suspense fallback={null}>
      <ItemNotFound />
    </Suspense>
  );
}
