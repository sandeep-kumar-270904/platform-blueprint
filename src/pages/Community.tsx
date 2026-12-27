import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { FeedLayout } from "@/components/community-feed/FeedLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Layers, ArrowRight } from "lucide-react";

const Community = () => {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <div className="container mx-auto px-4 py-8 flex-1 space-y-6">
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Subject Communities &amp; Organized Spaces</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Join structured student communities with dedicated spaces for Q&amp;A, shared resources, project showcases, and live sessions.
                </p>
              </div>
            </div>
            <Button size="sm" asChild className="shrink-0">
              <Link to="/communities">
                Explore Communities <ArrowRight className="h-4 w-4 ml-1.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
        <FeedLayout 
          title="Global Community" 
          description="A cross-college space to share ideas, ask questions, and connect with peers everywhere." 
        />
      </div>
    </div>
  );
};

export default Community;
