import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { aiAssistantApi } from '@/services/aiAssistantApi';
import { useAuth } from '@/hooks/useAuth';
import { isAdminUser } from '@/config/navigation';
import { CheckCircle2, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export const AIUsageAndSettingsPanel: React.FC<{ onStatusRefresh?: () => void }> = ({ onStatusRefresh }) => {
  const { user } = useAuth();
  const isAdmin = isAdminUser(user);

  const [usage, setUsage] = useState<any>(null);
  const [adminUsage, setAdminUsage] = useState<any>(null);
  const [configData, setConfigData] = useState<any>(null);

  const [userProvider, setUserProvider] = useState<'gemini' | 'openai_compatible'>('gemini');
  const [userModel, setUserModel] = useState('gemini-2.5-flash');
  const [userEndpoint, setUserEndpoint] = useState('');
  const [userApiKey, setUserApiKey] = useState('');

  const [platProvider, setPlatProvider] = useState<'gemini' | 'openai_compatible'>('gemini');
  const [platModel, setPlatModel] = useState('gemini-2.5-flash');
  const [platEndpoint, setPlatEndpoint] = useState('');
  const [platApiKey, setPlatApiKey] = useState('');
  const [platDailyLimit, setPlatDailyLimit] = useState('40');
  const [platAllowUserKeys, setPlatAllowUserKeys] = useState(true);

  const loadAll = async () => {
    try {
      const [uRes, cRes, admRes] = await Promise.all([
        aiAssistantApi.getUsage(),
        aiAssistantApi.getConfig(),
        isAdmin ? aiAssistantApi.getAdminUsage().catch(() => null) : Promise.resolve(null),
      ]);
      setUsage(uRes);
      setConfigData(cRes);
      setAdminUsage(admRes);

      if (cRes?.userConfig) {
        setUserProvider(cRes.userConfig.provider || 'gemini');
        setUserModel(cRes.userConfig.model || 'gemini-2.5-flash');
        setUserEndpoint(cRes.userConfig.endpointUrl || '');
      }
      if (cRes?.platformConfig) {
        setPlatProvider(cRes.platformConfig.provider || 'gemini');
        setPlatModel(cRes.platformConfig.model || 'gemini-2.5-flash');
        setPlatEndpoint(cRes.platformConfig.endpointUrl || '');
        setPlatDailyLimit(String(cRes.platformConfig.dailyLimitPerUser || 40));
        setPlatAllowUserKeys(cRes.platformConfig.allowUserProvidedKeys !== false);
      }
    } catch {
      toast.error('Failed to load AI usage & configuration');
    }
  };

  useEffect(() => {
    loadAll();
  }, [isAdmin]);

  const handleSaveConfig = async (scope: 'user' | 'platform') => {
    try {
      const payload =
        scope === 'platform'
          ? {
              scope: 'platform' as const,
              provider: platProvider,
              model: platModel,
              endpointUrl: platEndpoint,
              ...(platApiKey.trim() ? { apiKey: platApiKey.trim() } : {}),
              dailyLimitPerUser: Number(platDailyLimit) || 40,
              allowUserProvidedKeys: platAllowUserKeys,
            }
          : {
              scope: 'user' as const,
              provider: userProvider,
              model: userModel,
              endpointUrl: userEndpoint,
              ...(userApiKey.trim() ? { apiKey: userApiKey.trim() } : {}),
            };

      await aiAssistantApi.saveConfig(payload);
      if (scope === 'platform') setPlatApiKey('');
      else setUserApiKey('');
      toast.success('Encrypted credential configuration saved securely on backend');
      await loadAll();
      onStatusRefresh?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save configuration');
    }
  };

  const handleValidateKey = async (scope: 'user' | 'platform') => {
    try {
      const rawKey = scope === 'platform' ? platApiKey.trim() : userApiKey.trim();
      const res = await aiAssistantApi.validateConfig({
        scope,
        provider: scope === 'platform' ? platProvider : userProvider,
        model: scope === 'platform' ? platModel : userModel,
        endpointUrl: scope === 'platform' ? platEndpoint : userEndpoint,
        ...(rawKey ? { apiKey: rawKey } : {}),
      });
      if (res.valid) toast.success(res.message || 'Key validated');
      else toast.error(res.message || 'Validation failed');
      loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Validation request failed');
    }
  };

  const handleDeleteKey = async (scope: 'user' | 'platform') => {
    try {
      await aiAssistantApi.deleteConfig(scope);
      toast.success('Stored credential deleted');
      await loadAll();
      onStatusRefresh?.();
    } catch {
      toast.error('Failed to remove credential');
    }
  };

  const todayCalls = usage?.todayCalls || 0;
  const dailyLimit = usage?.dailyLimit || 40;
  const pct = Math.min(100, Math.round((todayCalls / Math.max(1, dailyLimit)) * 100));
  const eff = configData?.effective || {};

  return (
    <div className="space-y-6">
      {/* Personal Quota & Provider Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-slate-200/90 bg-white dark:bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Daily Usage &amp; Cost Controls</CardTitle>
            <CardDescription>Tracks per-user calls and distinguishes provider-reported vs estimated tokens.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="font-medium">{todayCalls} / {dailyLimit} requests today</span>
              <span className="text-muted-foreground">{usage?.remainingToday ?? dailyLimit} remaining</span>
            </div>
            <Progress value={pct} className="h-2" />
            {(usage?.byFeature || []).length > 0 && (
              <div className="space-y-1.5 pt-2 border-t text-xs">
                {usage.byFeature.slice(0, 6).map((f: any) => (
                  <div key={f._id} className="flex justify-between">
                    <span className="capitalize">{String(f._id).replace(/_/g, ' ')}</span>
                    <span className="text-muted-foreground">
                      {f.calls} call(s) · {f.reportedTokens > 0 ? `${f.reportedTokens} reported tok` : `${f.estimatedTokens} est tok`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white dark:bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" /> Active Provider Status
            </CardTitle>
            <CardDescription>API keys are stored encrypted server-side and never sent in full to browsers.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Provider / Model</span>
              <span className="font-medium">{eff.provider || 'gemini'} · {eff.model || 'gemini-2.5-flash'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Key Source</span>
              <Badge variant={eff.configured ? 'secondary' : 'outline'}>
                {eff.keySource === 'user_credential'
                  ? 'Personal Key'
                  : eff.keySource === 'platform_config'
                  ? 'Admin Platform Config'
                  : eff.keySource === 'env'
                  ? 'Server Environment'
                  : 'Not Configured'}
              </Badge>
            </div>
            {eff.maskedKey && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Masked Credential</span>
                <span className="font-mono text-xs bg-slate-100 px-2 py-0.5 rounded">{eff.maskedKey}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Personal Credential Settings */}
      {eff.allowUserKeys !== false && (
        <Card className="border-slate-200/90 bg-white dark:bg-card">
          <CardHeader>
            <CardTitle className="text-base">Personal AI Provider Key (Optional Override)</CardTitle>
            <CardDescription>
              Encrypted AES-256-GCM at rest on the backend and isolated from shared platform credentials.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label>Provider</Label>
                <Select value={userProvider} onValueChange={(v: any) => setUserProvider(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gemini">Google Gemini</SelectItem>
                    <SelectItem value="openai_compatible">OpenAI-Compatible</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Model</Label>
                <Input value={userModel} onChange={(e) => setUserModel(e.target.value)} placeholder="gemini-2.5-flash" />
              </div>
              <div>
                <Label>API Key {configData?.userConfig?.maskedKey ? `(Current: ${configData.userConfig.maskedKey})` : ''}</Label>
                <Input type="password" value={userApiKey} onChange={(e) => setUserApiKey(e.target.value)} placeholder="Paste key to set or rotate" />
              </div>
            </div>
            {userProvider === 'openai_compatible' && (
              <div>
                <Label>Base Endpoint URL</Label>
                <Input value={userEndpoint} onChange={(e) => setUserEndpoint(e.target.value)} placeholder="https://api.openai.com/v1" />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => handleSaveConfig('user')}>Save Key</Button>
              <Button size="sm" variant="outline" onClick={() => handleValidateKey('user')}>
                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> Validate Key
              </Button>
              {configData?.userConfig?.hasKey && (
                <Button size="sm" variant="ghost" onClick={() => handleDeleteKey('user')}>
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Remove Personal Key
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Admin Platform AI Configuration & Telemetry */}
      {isAdmin && (
        <Card className="border-slate-200/90 bg-white dark:bg-card">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" /> Admin Platform AI Controls &amp; Telemetry
            </CardTitle>
            <CardDescription>Configure shared credentials, per-user daily caps, and view 7-day usage metrics.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <Label>Platform Provider</Label>
                <Select value={platProvider} onValueChange={(v: any) => setPlatProvider(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gemini">Google Gemini</SelectItem>
                    <SelectItem value="openai_compatible">OpenAI-Compatible</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Default Model</Label>
                <Input value={platModel} onChange={(e) => setPlatModel(e.target.value)} />
              </div>
              <div>
                <Label>Daily Cap / User</Label>
                <Input type="number" min={1} max={500} value={platDailyLimit} onChange={(e) => setPlatDailyLimit(e.target.value)} />
              </div>
              <div>
                <Label>Platform Key {configData?.platformConfig?.maskedKey ? `(${configData.platformConfig.maskedKey})` : ''}</Label>
                <Input type="password" value={platApiKey} onChange={(e) => setPlatApiKey(e.target.value)} placeholder="Set shared key" />
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Switch checked={platAllowUserKeys} onCheckedChange={setPlatAllowUserKeys} id="allow-user-keys" />
              <Label htmlFor="allow-user-keys">Allow students to configure their own personal API keys</Label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => handleSaveConfig('platform')}>Save Platform Settings</Button>
              <Button size="sm" variant="outline" onClick={() => handleValidateKey('platform')}>Test Platform Key</Button>
              {configData?.platformConfig?.hasKey && (
                <Button size="sm" variant="ghost" onClick={() => handleDeleteKey('platform')}>Clear DB Key</Button>
              )}
            </div>

            {adminUsage && (
              <div className="pt-3 border-t text-xs text-muted-foreground">
                7-Day Platform Calls: <strong>{adminUsage.totalCalls7d}</strong> succeeded · <strong>{adminUsage.failedCalls7d}</strong> failed/limited
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
