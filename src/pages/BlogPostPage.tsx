import { MediaImage } from "../components/shared/media";
import { Container, Reveal, RevealHeading, Text } from "@/ui-kit";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { EditorialPageHero } from "../components/shared/editorial-page-hero";
import { usePublicContent } from "../lib/published-content";
import { articleMetadata } from "../lib/seo";
import { PageHead } from "../components/shared/page-head";

export function BlogPostPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: posts, status } = usePublicContent("blogPosts");
  const post = posts?.find(item => item.slug === slug);
  const offline = status === "offline";

  if (!post && (status === "loading" || status === "snapshot")) {
    return (
      <div className="page-container section-space min-h-screen" role="status">
        Загрузка статьи…
      </div>
    );
  }

  if (!post) {
    return (
      <div
        className="w-full min-h-screen bg-paper text-ink flex flex-col items-center justify-center p-5"
        data-ui-scheme="default"
      >
        {!offline && <PageHead page={{
          title: "Статья не найдена — Family Dent",
          description: "Вернитесь к статьям блога Family Dent.",
          noindex: true,
        }} />}
        <RevealHeading level={1} className="mb-4">
          {offline ? "Не удалось загрузить статью" : "Статья не найдена"}
        </RevealHeading>
        <Link
          to="/blog"
          className="text-brand-text hover:underline flex items-center gap-2"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Вернуться к блогу</span>
        </Link>
      </div>
    );
  }

  return (
    <article
      className="w-full flex flex-col min-h-screen bg-paper text-ink"
      data-ui-scheme="default"
    >
      <PageHead page={articleMetadata(post)} />
      <EditorialPageHero
        badge={post.category}
        title={post.title}
        description={`Автор: ${post.author} • ${post.date}`}
      />

      <Container width="readable" className="section-space-compact">
        <Link
          to="/blog"
          className="type-caption inline-flex items-center gap-2 text-brand-text hover:text-brand-text/80 transition-colors mb-6"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Вернуться ко всем статьям</span>
        </Link>

        <Reveal className="aspect-[16/9] w-full rounded-xl overflow-hidden mb-8 border border-rule shadow-card">
          <MediaImage
            src={post.image}
            alt={post.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        </Reveal>

        <Reveal
          className="type-body-sm bg-surface border border-rule rounded-xl p-5 desktop:p-8 shadow-card space-y-4 text-muted"
          data-ui-scheme="default"
        >
          <Text variant="heading-3" className="text-ink">
            {post.excerpt}
          </Text>
          <Text variant="body">{post.content}</Text>
        </Reveal>
      </Container>
    </article>
  );
}
