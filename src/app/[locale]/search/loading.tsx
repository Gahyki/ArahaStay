import { Container } from "@/components/ui/Container";

// Shown at once while a new search runs, so the button press always answers.
export default function SearchLoading() {
  return (
    <div aria-busy="true">
      <div className="border-b border-sand-200 bg-sand-100">
        <Container className="py-6 md:py-8">
          <div className="h-9 w-56 animate-pulse rounded-xl bg-sand-200" />
          <div className="mt-4 h-14 animate-pulse rounded-2xl bg-white" />
        </Container>
      </div>
      <Container className="flex flex-col gap-6 py-8 md:py-10">
        <div className="h-7 w-72 animate-pulse rounded-xl bg-sand-100" />
        <div className="h-96 animate-pulse rounded-2xl bg-sand-100 md:h-64" />
        <div className="h-96 animate-pulse rounded-2xl bg-sand-100 md:h-64" />
      </Container>
    </div>
  );
}
