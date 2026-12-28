export interface TaskMarker {
  title: string;
  category?: string;
}

export interface ParsedTaskMarkers {
  open: TaskMarker[];
  done: TaskMarker[];
}

const markerPattern = /(?:^|[^A-Za-z0-9_])(done:)?task:\s*([^\r\n]*)/g;

export function parseTaskMarkers(text: string): ParsedTaskMarkers {
  const open: TaskMarker[] = [];
  const done: TaskMarker[] = [];

  for (const line of text.split(/\r?\n/)) {
    markerPattern.lastIndex = 0;
    const match = markerPattern.exec(line);
    if (!match) {
      continue;
    }

    const marker = parseMarkerBody(match[2]);
    if (marker) {
      (match[1] ? done : open).push(marker);
    }
  }

  const completed = new Set(done.map(markerIdentity));
  return {
    open: open.filter((marker) => !completed.has(markerIdentity(marker))),
    done,
  };
}

function parseMarkerBody(body: string): TaskMarker | undefined {
  const value = body.trim();
  if (!value) {
    return undefined;
  }

  const separator = value.indexOf(":");
  if (separator < 0) {
    return { title: value };
  }

  const category = value.slice(0, separator).trim();
  const title = value.slice(separator + 1).trim();
  if (!category || !title) {
    return undefined;
  }
  return { title, category };
}

function markerIdentity(marker: TaskMarker): string {
  return JSON.stringify([marker.category?.trim() || undefined, marker.title.trim()]);
}
