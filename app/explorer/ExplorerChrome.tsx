'use client';

import type { ReactNode } from 'react';

export function ExplorerChrome({
  top,
  banner,
  menu,
  sidebar,
  toolbar,
  breadcrumbs,
  body,
  preview,
  selectionBar,
  dock,
  overlays,
}: {
  top: ReactNode;
  banner?: ReactNode;
  menu?: ReactNode;
  sidebar: ReactNode;
  toolbar: ReactNode;
  breadcrumbs: ReactNode;
  body: ReactNode;
  preview?: ReactNode;
  selectionBar?: ReactNode;
  dock: ReactNode;
  overlays?: ReactNode;
}) {
  return (
    <div className="nv-app">
      {top}
      {banner}
      {menu}
      <div className="flex flex-1 min-h-0">
        {sidebar}
        <div className="nv-main flex-1 min-h-0 overflow-hidden flex flex-col">
          {toolbar}
          {breadcrumbs}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{body}</div>
          {selectionBar}
        </div>
        {preview}
      </div>
      {dock}
      {overlays}
    </div>
  );
}
