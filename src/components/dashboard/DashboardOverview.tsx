import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { SectionHeader } from "@/components/ui/section-header";
import { ListItem } from "@/components/ui/list-item";
import { PageHeading } from "@/components/ui/typography";
import { DashboardEmptyState } from "./DashboardEmptyState";
import { useCountUp } from "@/hooks/useCountUp";

import {
  ArrowRight, Users, Lightbulb, Star, Target, Calendar,
  Sparkles, Lock, UserPlus, Flame, BookOpen, HelpCircle
} from "lucide-react";

import { PlacementPrepWidget } from "./PlacementPrepWidget";
import { RepairDashboardWidget } from "./RepairDashboardWidget";
import { RoommatesDashboardWidget } from "./RoommatesDashboardWidget";
import { RecentNotifications } from "./RecentNotifications";
import { LiveActivity } from "./LiveActivity";

// Data types from parent
interface Stats {
  notesCount: number | null;
  notesViews: number | null;
  notesDownloads: number | null;
  ideasCount: number | null;
  teamsCount: number | null;
  notificationsCount: number | null;
  totalQuizzes: number | null;
  avgQuizScore: number | null;
  classroomsCount: number | null;
  eventsCount: number | null;
  currentStreak: number | null;
}

export const DashboardOverview = ({ 
  stats, 
  achievements = [],
  setActiveSection, 
  isLoading 
}: { 
  stats: Stats, 
  achievements?: any[],
  setActiveSection?: (s: string) => void,
  isLoading?: boolean 
}) => {
  const currentStreak = stats.currentStreak ?? 0;
  const prefersReducedMotion = useReducedMotion();

  // Greeting Logic
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  // Animations
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: prefersReducedMotion ? 0 : 0.05
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: prefersReducedMotion ? 0 : 10 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.3, ease: "easeOut" }
    }
  };

  // Stats counting
  const displayStreak = useCountUp(currentStreak, 800);
  const displayTeams = useCountUp(stats.teamsCount ?? 0, 800);
  const displayIdeas = useCountUp(stats.ideasCount ?? 0, 800);
  const displayNotes = useCountUp(stats.notesCount ?? 0, 800);
  const displayQuizzes = useCountUp(stats.totalQuizzes ?? 0, 800);

  // Dynamic Hero Logic
  let heroCTA = {
    title: "Ready to jump in?",
    description: "You haven't joined a study group or team yet. Connect with peers and start collaborating.",
    actionLabel: "Find a Team",
    actionIcon: ArrowRight,
    actionHref: "/team-hunt"
  };

  if (stats.teamsCount > 0 && stats.ideasCount === 0) {
    heroCTA = {
      title: "Share your ideas",
      description: "You are active in teams! Why not pitch your own startup idea?",
      actionLabel: "Post an Idea",
      actionIcon: Lightbulb,
      actionHref: "/innovation-hub"
    };
  } else if ((stats.teamsCount ?? 0) > 0 && (stats.ideasCount ?? 0) > 0 && (stats.notesCount ?? 0) === 0) {
    heroCTA = {
      title: "Help the community",
      description: "Upload your study notes to help others and earn badges.",
      actionLabel: "Upload Notes",
      actionIcon: ArrowRight,
      actionHref: "/notes"
    };
  } else if ((stats.teamsCount ?? 0) > 0 && (stats.ideasCount ?? 0) > 0 && (stats.notesCount ?? 0) > 0) {
    heroCTA = {
      title: "You're crushing it",
      description: "Keep up the great work! Discover new hackathons and events to showcase your skills.",
      actionLabel: "Explore Events",
      actionIcon: Calendar,
      actionHref: "/events"
    };
  }

  return (
    <motion.div 
      className="space-y-6"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* 1. Identity Strip */}
      <motion.div variants={itemVariants} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <PageHeading className="flex items-center gap-2.5">
              <span>{greeting}</span>
              <StatusBadge status="success" label="Active" />
            </PageHeading>
            <p className="text-sm text-muted-foreground mt-0.5">Here is what's happening today.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <StatCard
            label="Streak"
            value={stats.currentStreak !== null ? displayStreak : "—"}
            icon={Flame}
            loading={isLoading}
          />
          <StatCard
            label="Teams"
            value={stats.teamsCount !== null ? displayTeams : "—"}
            icon={Users}
            loading={isLoading}
            href="/team-hunt"
          />
          <StatCard
            label="Ideas"
            value={stats.ideasCount !== null ? displayIdeas : "—"}
            icon={Lightbulb}
            loading={isLoading}
            href="/innovation-hub"
          />
          <StatCard
            label="Notes"
            value={stats.notesCount !== null ? displayNotes : "—"}
            icon={BookOpen}
            loading={isLoading}
            href="/notes"
          />
          <StatCard
            label="Quizzes"
            value={stats.totalQuizzes !== null ? displayQuizzes : "—"}
            icon={HelpCircle}
            loading={isLoading}
            href="/quizzes"
            className="col-span-2 sm:col-span-1"
          />
        </div>
      </motion.div>

      {/* 2. Primary Action Module & Explore Row */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2 h-full">
          {isLoading ? (
            <Skeleton className="h-full min-h-[200px] w-full rounded-xl" />
          ) : (
            <DashboardEmptyState
              tier="primary"
              icon={heroCTA.actionIcon}
              title={heroCTA.title}
              description={heroCTA.description}
              actionLabel={heroCTA.actionLabel}
              actionIcon={ArrowRight}
              actionHref={heroCTA.actionHref}
            />
          )}
        </div>
        <div className="flex flex-col gap-3">
          {[
            { to: "/creators", icon: Sparkles, title: "Creators Zone", desc: "Monetize content" },
            { to: "/study-groups", icon: Users, title: "Study Groups", desc: "Join active sessions" },
            { to: "/events", icon: Calendar, title: "Upcoming Events", desc: "Discover hackathons" }
          ].map((item) => (
            <ListItem
              key={item.to}
              to={item.to}
              icon={item.icon}
              title={item.title}
              description={item.desc}
              showChevron
              className="flex-1"
            />
          ))}
        </div>
      </motion.div>

      {/* 3. Active Items Row */}
      <motion.div variants={itemVariants} className="space-y-3">
        <SectionHeader title="Your active items" as="h2" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {isLoading ? (
            <>
              <Skeleton className="h-[76px] rounded-xl" />
              <Skeleton className="h-[76px] rounded-xl" />
              <Skeleton className="h-[76px] rounded-xl" />
            </>
          ) : (
            <>
              <DashboardEmptyState
                tier="secondary"
                icon={Users}
                title={(stats.teamsCount ?? 0) > 0 ? "You have active teams" : "No active teams"}
                actionLabel={(stats.teamsCount ?? 0) > 0 ? "Manage" : "Create"}
                actionHref={(stats.teamsCount ?? 0) > 0 ? "/team-hunt" : "/team-hunt/create"}
              />
              <DashboardEmptyState
                tier="secondary"
                icon={Lightbulb}
                title={(stats.ideasCount ?? 0) > 0 ? "Your ideas are gaining traction" : "No ideas posted"}
                actionLabel={(stats.ideasCount ?? 0) > 0 ? "View" : "Post"}
                actionHref="/innovation-hub"
              />
              <DashboardEmptyState
                tier="secondary"
                icon={UserPlus}
                title="No join requests"
                actionLabel="Browse"
                actionHref="/team-hunt"
              />
            </>
          )}
        </div>
      </motion.div>

      {/* 4. Discovery Row */}
      <motion.div variants={itemVariants} className="space-y-3">
        <SectionHeader title="Discover" as="h2" />
        <div className="grid gap-4 lg:grid-cols-3">
          <PlacementPrepWidget />
          <RepairDashboardWidget />
          <RoommatesDashboardWidget />
        </div>
      </motion.div>

      {/* 5. Progress Block */}
      <motion.div variants={itemVariants}>
        <Card className="border-border bg-card overflow-hidden shadow-sm rounded-xl">
          <div className="p-5 flex flex-col md:flex-row gap-6">
            <div className="flex-1 space-y-5">
              <h2 className="text-[15px] font-medium">Your progress</h2>
              {isLoading ? (
                <div className="grid grid-cols-3 gap-4">
                  <Skeleton className="h-12 w-16" />
                  <Skeleton className="h-12 w-16" />
                  <Skeleton className="h-12 w-16" />
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <div className="text-[20px] font-medium">{stats.notesCount !== null ? displayNotes : "—"}</div>
                    <div className="text-[12px] text-muted-foreground">Notes uploaded</div>
                  </div>
                  <div>
                    <div className="text-[20px] font-medium">{stats.ideasCount !== null ? displayIdeas : "—"}</div>
                    <div className="text-[12px] text-muted-foreground">Ideas posted</div>
                  </div>
                  <div>
                    <div className="text-[20px] font-medium">{stats.teamsCount !== null ? displayTeams : "—"}</div>
                    <div className="text-[12px] text-muted-foreground">Teams joined</div>
                  </div>
                </div>
              )}
              
              <div className="space-y-3 pt-3 border-t border-border">
                <div className="text-[13px] font-medium flex items-center gap-2">
                  <Star className="h-4 w-4 text-primary" /> Recent Achievements
                </div>
                {isLoading ? (
                  <Skeleton className="h-6 w-48" />
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {achievements.length > 0 ? (
                      achievements.map((achievement, idx) => (
                        <Badge key={idx} variant="secondary" className="font-normal text-[12px] bg-muted/50 text-muted-foreground">
                          {achievement.icon === 'flame' && <Flame className="h-3 w-3 mr-1 text-orange-500" />}
                          {achievement.icon === 'target' && <Target className="h-3 w-3 mr-1 text-blue-500" />}
                          {achievement.icon === 'book' && <Sparkles className="h-3 w-3 mr-1 text-purple-500" />}
                          {!achievement.icon && <Lock className="h-3 w-3 mr-1" />}
                          {achievement.name}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">No recent achievements</span>
                    )}
                  </div>
                )}
              </div>
            </div>
            
            <div className="flex-1 md:border-l md:border-border md:pl-6 space-y-4">
              <h3 className="text-[13px] font-medium">Weekly Goals</h3>
              {isLoading ? (
                <div className="space-y-4">
                  <Skeleton className="h-6 w-full" />
                  <Skeleton className="h-6 w-full" />
                  <Skeleton className="h-6 w-full" />
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-[12px] mb-1.5">
                      <span className="text-muted-foreground">Current Streak</span>
                      <span className="font-medium">{currentStreak}/7 Days</span>
                    </div>
                    <div className="h-1.5 w-full bg-secondary overflow-hidden rounded-full">
                      <motion.div 
                        className="h-full bg-primary" 
                        initial={{ width: 0 }}
                        animate={{ width: `${(currentStreak / 7) * 100}%` }}
                        transition={{ duration: 1, ease: "easeOut" }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[12px] mb-1.5">
                      <span className="text-muted-foreground">Notes Goal</span>
                      <span className="font-medium">{stats.notesCount ?? 0}/10 Uploads</span>
                    </div>
                    <div className="h-1.5 w-full bg-secondary overflow-hidden rounded-full">
                      <motion.div 
                        className="h-full bg-primary" 
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(((stats.notesCount ?? 0) / 10) * 100, 100)}%` }}
                        transition={{ duration: 1, ease: "easeOut" }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[12px] mb-1.5">
                      <span className="text-muted-foreground">Ideas Goal</span>
                      <span className="font-medium">{stats.ideasCount ?? 0}/5 Posts</span>
                    </div>
                    <div className="h-1.5 w-full bg-secondary overflow-hidden rounded-full">
                      <motion.div 
                        className="h-full bg-primary" 
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(((stats.ideasCount ?? 0) / 5) * 100, 100)}%` }}
                        transition={{ duration: 1, ease: "easeOut" }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>
      </motion.div>

      {/* 6. Ambient Footer */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border">
        <div>
          <h2 className="text-[13px] font-medium mb-3 flex items-center justify-between">
            Recent Notifications
            {setActiveSection && (
              <button 
                onClick={() => setActiveSection("notifications")} 
                className="text-[12px] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded px-1"
              >
                View All
              </button>
            )}
          </h2>
          <RecentNotifications onNavigate={() => setActiveSection && setActiveSection("notifications")} />
        </div>
        <div>
          <h2 className="text-[13px] font-medium mb-3">Live Activity</h2>
          <LiveActivity />
        </div>
      </motion.div>
    </motion.div>
  );
};
