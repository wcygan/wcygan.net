import { createFileRoute } from "@tanstack/react-router";
import { HomeWritingList } from "~/components/HomeWritingList";
import { getAllPosts } from "~/lib/services/blog";

export const Route = createFileRoute("/writing")({
  loader: () => ({ posts: getAllPosts() }),
  head: () => ({
    meta: [{ title: "Writing - Will Cygan" }],
  }),
  component: WritingPage,
});

function WritingPage() {
  const { posts } = Route.useLoaderData();

  return (
    <div className="home-page">
      <section className="home-section" aria-labelledby="writing">
        <h2 className="home-section-title" id="writing" tabIndex={-1}>
          Writing
        </h2>
        <HomeWritingList posts={posts} />
      </section>
    </div>
  );
}
