import { readAtLabel } from "@/lib/format";

// The empty state: no discharge has been recorded yet, so there is no seal to show broken.
export function SealUnbroken({ readAt }: { readAt: string }) {
  return (
    <>
      <figure className="hero-stage">
        <div className="seal-stage seal-empty">
          <p>No approval has been discharged yet. The first one appears here, read from chain.</p>
        </div>
        <figcaption className="stage-caption">
          <span>
            Read from chain <time dateTime={readAt}>{readAtLabel(readAt)}</time>
          </span>
        </figcaption>
      </figure>
      <div className="docket" />
    </>
  );
}
