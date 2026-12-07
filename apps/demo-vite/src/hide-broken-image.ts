import type { SyntheticEvent } from "react";

const hideBrokenImage = (event: SyntheticEvent<HTMLImageElement>) => {
  event.currentTarget.hidden = true;
};

export { hideBrokenImage };
