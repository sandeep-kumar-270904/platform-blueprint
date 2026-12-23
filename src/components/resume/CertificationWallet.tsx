import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/skeleton";
import { Plus, ShieldCheck, ShieldAlert, Trash2, Award } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

export const CertificationWallet = () => {
  const [certs, setCerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchCerts = useCallback(async () => {
    setLoading(true);
    setUnavailable(false);
    setError(null);
    try {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/certifications`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.status === 404 || res.status === 501 || res.status === 503) {
        setUnavailable(true);
        setCerts([]);
      } else if (res.ok) {
        setCerts(await res.json());
      } else {
        setError(`Unable to load certifications (${res.status}).`);
      }
    } catch {
      setError('Unable to reach certifications service.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCerts();
  }, [fetchCerts]);

  const addCert = async () => {
    try {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/certifications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          name: 'New Certification',
          issuer: 'Issuer',
          issueDate: new Date().toISOString().split('T')[0]
        })
      });
      if (res.ok) {
        fetchCerts();
        toast("Certification Added", {
          description: "Share this milestone with the community?",
          action: {
            label: "Share",
            onClick: () => navigate(`/community?template=achievement&prefill=I+just+earned+my+New+Certification+certification!`)
          }
        });
      } else {
        toast.error("Certifications service is currently unavailable.");
      }
    } catch {
      toast.error("Failed to add certification.");
    }
  };

  const deleteCert = async (id: string) => {
    try {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/certifications/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) fetchCerts();
    } catch {
      toast.error("Failed to delete certification.");
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-xl font-semibold">Certifications Wallet</h2>
          <p className="text-sm text-muted-foreground">Manage your earned and verified credentials.</p>
        </div>
        {!unavailable && !error && (
          <Button size="sm" onClick={addCert}><Plus className="h-4 w-4 mr-1.5" /> Add Certification</Button>
        )}
      </div>

      {unavailable ? (
        <EmptyState
          variant="offline"
          icon={Award}
          title="Certifications Service Temporarily Unavailable"
          description="The certifications API endpoint (/api/certifications) is not mounted on this server yet. Skill assessment badges remain available under Skill Assessments."
          actionLabel="Open Skill Assessments"
          onAction={() => navigate('/assessments')}
        />
      ) : error ? (
        <ErrorState title="Unable to load certifications" description={error} onRetry={fetchCerts} />
      ) : certs.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No Certifications"
          description="Add your first certification to your wallet."
          actionLabel="Add Certification"
          onAction={addCert}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {certs.map(cert => (
            <Card key={cert._id}>
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                <CardTitle className="text-base">{cert.name}</CardTitle>
                {cert.verificationStatus === 'platform_verified' ? (
                  <StatusBadge status="success" icon={ShieldCheck} label="Verified" />
                ) : (
                  <StatusBadge status="neutral" icon={ShieldAlert} label="Unverified" />
                )}
              </CardHeader>
              <CardContent>
                <div className="space-y-1.5 text-sm text-muted-foreground">
                  <p><strong className="text-foreground">Issuer:</strong> {cert.issuer}</p>
                  <p><strong className="text-foreground">Issued:</strong> {new Date(cert.issueDate).toLocaleDateString()}</p>
                  <div className="flex justify-end pt-3">
                    <Button variant="ghost" size="icon" className="text-destructive" aria-label={`Delete ${cert.name}`} onClick={() => deleteCert(cert._id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
