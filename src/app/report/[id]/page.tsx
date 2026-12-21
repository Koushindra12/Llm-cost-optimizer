import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoadingState } from "@/components/ui/loading-state";

async function ReportHeaderBadge({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Badge variant="default">ID: {id}</Badge>;
}

export default function ShareReportStubPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827]">
      <header className="border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex h-15 max-w-5xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Workspace
            </Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Card>
          <CardHeader>
            <div className="mb-1 flex items-center gap-2">
              <Badge variant="accent">Public Report Preview</Badge>
              <Suspense fallback={<Badge variant="default">Loading ID...</Badge>}>
                <ReportHeaderBadge params={params} />
              </Suspense>
            </div>
            <CardTitle>Shareable Cost Analysis Report</CardTitle>
            <CardDescription>
              Full PII-free public report, URL copy interaction, and Open Graph
              preview card arrive in Stage 7.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<LoadingState rows={2} />}>
              <Button size="sm" asChild>
                <Link href="/dashboard">Open Cost Analysis</Link>
              </Button>
            </Suspense>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
