import PageTitle from "@/components/PageTitle";
import IdeasView from "@/components/IdeasView";

export default function IdeasPage({ searchParams }: { searchParams: { idea?: string } }) {
  return (
    <>
      <PageTitle title="Ideas">The ideas behind the news, in plain words, with the stories that teach them.</PageTitle>
      <IdeasView selected={searchParams.idea ?? ""} />
    </>
  );
}
