import { redirect } from "next/navigation";

export const metadata = {
  title: "Workspace Redirect | Wyndrom UI",
  description: "Compatibility redirect for the Wyndrom product workspace."
};

const appendSearchParams = (
  params: URLSearchParams,
  value: string | string[] | undefined,
  key: string
): void => {
  if (typeof value === "undefined") {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      params.append(key, item);
    }
    return;
  }

  params.set(key, value);
};

export default async function AnalysisPage(props: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = (await props.searchParams) ?? {};
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    appendSearchParams(params, value, key);
  }

  redirect(params.size > 0 ? `/workspace?${params.toString()}` : "/workspace");
}
