import prisma from "@/lib/prisma";

export default async function PolicyPage({ pageKey, eyebrow, title, description }) {
  let content = "";
  try {
    const row = await prisma.siteSetting.findUnique({ where: { key: "pageContent" } });
    if (row?.value) {
      const pages = JSON.parse(row.value);
      if (Array.isArray(pages)) content = pages.find((page) => page.key === pageKey)?.content || "";
    }
  } catch (error) {
    console.error(`Failed to load ${pageKey} content:`, error);
  }

  return (
    <main className="min-h-screen bg-black text-white">
      <section className="border-b border-white/10">
        <div className="mx-auto max-w-5xl px-5 py-20 sm:px-8 sm:py-28">
          <p className="text-[10px] font-bold uppercase tracking-[.35em] text-amber-400">{eyebrow}</p>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight sm:text-6xl">{title}</h1>
          <p className="mt-6 max-w-2xl text-sm leading-7 text-white/45">{description}</p>
        </div>
      </section>
      <section className="mx-auto max-w-5xl px-5 py-14 sm:px-8 sm:py-20">
        {content ? (
          <article className="whitespace-pre-line text-sm leading-8 text-white/65 sm:text-base">{content}</article>
        ) : (
          <p className="rounded-2xl border border-white/10 bg-white/[.025] p-6 text-sm leading-7 text-white/40">This policy is being prepared. Please contact VÉRANE if you need clarification before placing an order.</p>
        )}
      </section>
    </main>
  );
}
