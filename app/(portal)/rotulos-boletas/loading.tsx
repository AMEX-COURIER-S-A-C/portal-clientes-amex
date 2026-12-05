import React from 'react';

export default function RotulosBoletasLoading() {
  return (
    <div className="space-y-4">
      <div className="h-20 rounded-xl bg-white border border-slate-200 animate-pulse" />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ))}
      </div>
      <div className="h-32 rounded-xl bg-white border border-slate-200 animate-pulse" />
    </div>
  );
}
