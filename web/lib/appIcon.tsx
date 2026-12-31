import { ImageResponse } from "next/og";

export function appIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0f172a",
          color: "#34d399",
          fontSize: size * 0.45,
          fontWeight: 700,
        }}
      >
        IQ
      </div>
    ),
    { width: size, height: size },
  );
}
