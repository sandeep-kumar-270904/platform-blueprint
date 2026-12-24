import React from 'react';
import { Header } from '@/components/layout/Header';
import { AdminClassrooms } from '@/components/admin/AdminClassrooms';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function AdminClassroomsPanel() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container w-full mx-auto px-4 pt-24 pb-10 space-y-6">
        <div className="flex items-center gap-4 mb-6">
          <button onClick={() => navigate('/admin')} className="p-2 hover:bg-accent rounded-full" aria-label="Go back to Admin Panel">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-3xl font-bold">Virtual Classrooms Admin</h1>
        </div>
        
        <AdminClassrooms />
      </div>
    </div>
  );
}
