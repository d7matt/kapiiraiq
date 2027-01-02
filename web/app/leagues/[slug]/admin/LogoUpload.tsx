"use client";

// Shrinks the picture in the browser so that it stays small for phones and cards.
export default function LogoUpload({ save }: { save: (data: string | null) => void }) {
  async function pick(file: File) {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, 300 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL("image/png");
    save(png.length <= 150000 ? png : canvas.toDataURL("image/jpeg", 0.85));
  }
  return (
    <section className="space-y-2 rounded-2xl border border-current/10 p-4">
      <h2 className="font-semibold">Title sponsor logo</h2>
      <input type="file" accept="image/png,image/jpeg" aria-label="Sponsor logo"
        onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      <button className="block underline" onClick={() => save(null)}>Remove logo</button>
    </section>
  );
}
