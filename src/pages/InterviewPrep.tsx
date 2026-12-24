import { useState } from "react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SectionHeader } from "@/components/ui/section-header";
import { SearchInput } from "@/components/ui/search-input";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/skeleton";
import { useInterviewCompanies } from "@/hooks/useInterviewPrep";
import { Building2, BookOpen, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const InterviewPrep = () => {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");

  const { data: companies, isLoading, isError, refetch } = useInterviewCompanies(search, type);

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Placement Preparation"
          title="Company Interview Prep"
          description="Company-specific hiring stages, technical question banks, student experiences, and OA simulations."
          breadcrumbs={[
            { label: "Placement Hub", href: "/placement" },
            { label: "Interview Prep" },
          ]}
        />

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <SearchInput
            placeholder="Search companies (e.g. Google, TCS)..."
            value={search}
            onChange={setSearch}
            containerClassName="md:col-span-2"
            aria-label="Search target companies"
          />

          <Select value={type} onValueChange={setType}>
            <SelectTrigger aria-label="Filter by company type">
              <SelectValue placeholder="Company Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="Product-based">Product-based</SelectItem>
              <SelectItem value="Service-based">Service-based</SelectItem>
              <SelectItem value="Startup">Startup</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Company Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : isError ? (
          <ErrorState
            title="Unable to load company guides"
            description="Verify your authentication session or backend availability and try again."
            onRetry={() => refetch()}
          />
        ) : !companies?.length ? (
          <EmptyState
            icon={Building2}
            title="No companies match your filters"
            description="Try a different search keyword or select All Types."
            actionLabel={search || type !== "all" ? "Reset filters" : undefined}
            onAction={
              search || type !== "all"
                ? () => {
                    setSearch("");
                    setType("all");
                  }
                : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {companies.map((company) => (
              <Card key={company._id} variant="interactive" className="flex flex-col">
                <CardHeader className="pb-4 border-b border-border">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10 border border-border bg-white">
                      <AvatarImage src={company.logoUrl} className="object-contain p-1" />
                      <AvatarFallback className="bg-primary/10 text-primary font-bold">
                        {company.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <h2 className="font-semibold text-base truncate">{company.name}</h2>
                      <Badge variant="secondary" className="text-[11px] font-normal">
                        {company.companyType}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 space-y-4 mt-auto">
                  <div className="flex justify-between text-sm text-muted-foreground type-numeric">
                    <div className="flex items-center gap-1.5">
                      <Users className="h-4 w-4" aria-hidden="true" />
                      <span>{company.experienceCount || 0} Experiences</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                      <span>{company.guideCount || 0} Guides</span>
                    </div>
                  </div>

                  <Button className="w-full" asChild>
                    <Link to={`/placement/interview-prep/${company._id}`}>View Guide</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default InterviewPrep;
