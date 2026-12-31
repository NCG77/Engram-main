import { useEffect } from "react";

const DEFAULT_TITLE = "Engram — Store Your Digital Self Online";

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title || DEFAULT_TITLE;
  }, [title]);
}

export default usePageTitle;
