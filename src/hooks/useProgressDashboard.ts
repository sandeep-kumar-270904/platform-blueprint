import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const API_URL = `${API_BASE}/api/progress`;

const authHeaders = () => {
  const token = localStorage.getItem('token') || '';
  return {
    Authorization: `Bearer ${token}`,
    'x-auth-token': token,
  };
};

export interface ProgressData {
  overallReadiness: number;
  dsaStats: { totalSolved: number; easy: number; medium: number; hard: number; };
  interviewPrepStats: { companiesTargeted: number; targetReadiness: number; itemsReviewed: number; };
  mockStats: { completed: number; upcoming: number; averageRating: number; };
  history: string[]; // Raw date strings
  focusAreas: { title: string; desc: string; link: string; btnText: string; }[];
  targetCompanies: any[]; // Populated company_ids array
}

export const useProgressDashboard = () => {
  return useQuery<ProgressData>({
    queryKey: ['progress-dashboard'],
    queryFn: async () => {
      const { data } = await axios.get(`${API_URL}/dashboard`, {
        headers: authHeaders()
      });
      return data;
    }
  });
};

export const useTargetCompanies = () => {
  return useQuery({
    queryKey: ['target-companies'],
    queryFn: async () => {
      const { data } = await axios.get(`${API_URL}/target-companies`, {
        headers: authHeaders()
      });
      return data;
    }
  });
};

export const useUpdateTargetCompanies = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (company_ids: string[]) => {
      const { data } = await axios.post(`${API_URL}/target-companies`, { company_ids }, {
        headers: authHeaders()
      });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['target-companies'] });
      queryClient.invalidateQueries({ queryKey: ['progress-dashboard'] });
    }
  });
};
