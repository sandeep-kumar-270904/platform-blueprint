import { Badge } from "@/components/ui/badge";
import {
  MapPin,
  Users,
  ShieldCheck,
  Heart,
  Flag,
  Building2,
  Star,
  ArrowUpRight,
} from "lucide-react";
import { Hostel, useReportHostel } from "@/hooks/useHostels";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useSavedHostelIds, useToggleSaveHostel } from "@/hooks/useSavedHostels";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

interface HostelCardProps {
  hostel: Hostel;
  onClick: () => void;
}

export const HostelCard = ({ hostel, onClick }: HostelCardProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: savedHostels = [] } = useSavedHostelIds(user?._id);
  const toggleSaveMutation = useToggleSaveHostel();
  const reportMutation = useReportHostel();

  const isSaved = savedHostels.includes(hostel._id);

  const handleSaveClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      toast({
        title: "Authentication Required",
        description: "Please log in to save this hostel.",
      });
      return;
    }
    toggleSaveMutation.mutate({
      userId: user._id,
      hostelId: hostel._id,
      isCurrentlySaved: isSaved,
    });
  };

  return (
    <article
      className={cn(
        "group rounded-[22px] bg-white dark:bg-[#0D1A34] border border-slate-200/80 dark:border-white/10 shadow-[0_6px_26px_-10px_rgba(15,23,42,0.08)] hover:shadow-[0_14px_34px_-12px_rgba(15,23,42,0.14)] hover:-translate-y-0.5 transition-all duration-300 cursor-pointer flex flex-col overflow-hidden",
        hostel.isFull && "opacity-80 grayscale-[0.4]"
      )}
      onClick={onClick}
    >
      {/* Inset Rounded Image Frame (Estateo Card Aesthetic) */}
      <div className="p-2.5 pb-0">
        <div className="relative aspect-[16/10] rounded-2xl bg-slate-100 dark:bg-white/5 overflow-hidden">
          {hostel.photos && hostel.photos.length > 0 ? (
            <img
              src={`${API_URL}${hostel.photos[hostel.coverPhotoIndex || 0] || hostel.photos[0]}`}
              alt={hostel.name}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-100 dark:bg-white/5">
              <Building2 className="h-12 w-12 text-slate-400/40" aria-hidden="true" />
            </div>
          )}

          {/* Top-Left Status Pills */}
          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
            {hostel.isFull ? (
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-amber-100/95 text-amber-800 backdrop-blur-sm shadow-xs">
                Full
              </span>
            ) : hostel.verificationStatus === "verified" ? (
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-emerald-100/95 text-emerald-800 backdrop-blur-sm shadow-xs">
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                Verified
              </span>
            ) : (
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-white/90 text-slate-800 backdrop-blur-sm shadow-xs">
                {hostel.type}
              </span>
            )}
          </div>

          {/* Top-Right Quick Actions */}
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="bg-white/85 hover:bg-white text-slate-700 backdrop-blur-sm rounded-full w-8 h-8 shadow-xs"
              onClick={handleSaveClick}
              disabled={toggleSaveMutation.isPending}
              title={isSaved ? "Unsave Hostel" : "Save Hostel"}
              aria-label={isSaved ? "Unsave Hostel" : "Save Hostel"}
            >
              <Heart
                className={cn(
                  "h-3.5 w-3.5",
                  isSaved ? "fill-rose-500 text-rose-500" : "text-slate-700"
                )}
              />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="opacity-0 group-hover:opacity-100 transition-opacity bg-white/85 hover:bg-rose-500 hover:text-white text-slate-600 backdrop-blur-sm rounded-full w-8 h-8 shadow-xs"
              onClick={(e) => {
                e.stopPropagation();
                if (confirm("Report this listing?")) {
                  reportMutation.mutate(
                    { id: hostel._id, reason: "Inappropriate or fake listing" },
                    {
                      onSuccess: () =>
                        toast({
                          title: "Listing Reported",
                          description: "Our moderation team will review this listing.",
                        }),
                      onError: (err: any) =>
                        toast({ variant: "destructive", title: err.message }),
                    }
                  );
                }
              }}
              title="Report Listing"
              aria-label="Report Listing"
            >
              <Flag className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 sm:p-5 flex flex-col flex-1 gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3
              className="font-semibold text-[16px] text-slate-900 dark:text-white line-clamp-1"
              title={hostel.name}
            >
              {hostel.name}
            </h3>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
              <Star
                className={cn(
                  "w-3.5 h-3.5",
                  hostel.rating > 0
                    ? "text-amber-500 fill-amber-500"
                    : "text-slate-300 dark:text-slate-600"
                )}
                aria-hidden="true"
              />
              {hostel.rating > 0 ? hostel.rating.toFixed(1) : "New"}
            </span>
          </div>

          <div className="flex items-center text-xs text-slate-500 dark:text-slate-400">
            <MapPin className="h-3.5 w-3.5 mr-1 shrink-0" aria-hidden="true" />
            <span className="line-clamp-1">{hostel.address}</span>
          </div>
        </div>

        {/* Metadata Chips */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
          <Badge variant="secondary" className="rounded-full text-[10.5px] font-medium px-2.5 py-0.5">
            {hostel.type}
          </Badge>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-white/10 px-2.5 py-0.5">
            <Users className="h-3 w-3" aria-hidden="true" />
            {hostel.availableBeds} beds left
          </span>
          {hostel.amenities.slice(0, 2).map((amenity) => (
            <span
              key={amenity}
              className="rounded-full bg-slate-100/80 dark:bg-white/5 px-2 py-0.5 text-slate-500 dark:text-slate-400"
            >
              {amenity}
            </span>
          ))}
        </div>

        {/* Price + Signature Dark Explore CTA Pill */}
        <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-0.5">
              <span className="text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                ₹{hostel.pricing.toLocaleString()}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">/mo</span>
            </div>
            {hostel.deposit?.amount > 0 && (
              <p className="text-[10.5px] text-amber-600 dark:text-amber-400">
                + ₹{hostel.deposit.amount.toLocaleString()} deposit
              </p>
            )}
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-3.5 py-1.5 text-xs font-medium group-hover:bg-[#7C5CFC] dark:group-hover:bg-[#7C5CFC] dark:group-hover:text-white transition-colors shrink-0">
            <span>Explore</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </article>
  );
};
