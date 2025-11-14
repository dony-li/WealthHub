import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { Resend } from "https://esm.sh/resend@4.0.0";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface TrialUser {
  user_id: string;
  email: string;
  full_name: string;
  expires_at: string;
  days_left: number;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get all active trial subscriptions expiring in 1, 3, 7, or 14 days
    const { data: expiringTrials, error: trialsError } = await supabase
      .from("subscriptions")
      .select(`
        user_id,
        expires_at,
        profiles!inner(full_name)
      `)
      .eq("status", "active")
      .eq("plan", "pro")
      .gte("expires_at", new Date().toISOString())
      .lte("expires_at", new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString());

    if (trialsError) {
      console.error("Error fetching trials:", trialsError);
      throw trialsError;
    }

    console.log(`Found ${expiringTrials?.length || 0} expiring trials`);

    // Get user emails from auth
    const userIds = expiringTrials?.map((t: any) => t.user_id) || [];
    
    const trialUsers: TrialUser[] = [];
    
    for (const trial of expiringTrials || []) {
      const { data: { user }, error: userError } = await supabase.auth.admin.getUserById(trial.user_id);
      
      if (!userError && user?.email) {
        const expiresAt = new Date(trial.expires_at);
        const now = new Date();
        const daysLeft = Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        
        // Only send reminders at specific intervals
        if ([1, 3, 7, 14].includes(daysLeft)) {
          const profiles = trial.profiles as any;
          const fullName = profiles?.full_name || "User";
          
          trialUsers.push({
            user_id: trial.user_id,
            email: user.email,
            full_name: fullName,
            expires_at: trial.expires_at,
            days_left: daysLeft,
          });
        }
      }
    }

    console.log(`Sending reminders to ${trialUsers.length} users`);

    // Send reminder emails
    const emailPromises = trialUsers.map(async (user) => {
      try {
        const emailResponse = await resend.emails.send({
          from: "Trial Reminder <onboarding@resend.dev>",
          to: [user.email],
          subject: `Your trial expires in ${user.days_left} day${user.days_left > 1 ? 's' : ''}!`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h1 style="color: #333;">Hi ${user.full_name}!</h1>
              <p style="font-size: 16px; color: #555;">
                Your trial subscription will expire in <strong>${user.days_left} day${user.days_left > 1 ? 's' : ''}</strong>.
              </p>
              <p style="font-size: 16px; color: #555;">
                To continue enjoying all PRO features, please upgrade your subscription.
              </p>
              <div style="margin: 30px 0;">
                <a href="${supabaseUrl.replace('sankgjokzhencoeyymdg', 'id-preview--1b7d8f0f-67f2-4efb-a85a-eb6cd30a9491.lovable.app')}/subscription" 
                   style="background-color: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
                  Upgrade Now
                </a>
              </div>
              <p style="font-size: 14px; color: #888;">
                After your trial expires, you'll still have access to free features.
              </p>
            </div>
          `,
        });

        console.log(`Email sent to ${user.email}:`, emailResponse);
        return { success: true, email: user.email };
      } catch (error) {
        console.error(`Failed to send email to ${user.email}:`, error);
        return { success: false, email: user.email, error };
      }
    });

    const results = await Promise.all(emailPromises);
    const successful = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    // Expire trials that have passed their expiration date
    const { data: expiredTrials, error: expiredError } = await supabase
      .from("subscriptions")
      .update({ status: "expired" })
      .eq("status", "active")
      .lt("expires_at", new Date().toISOString())
      .select();

    if (expiredError) {
      console.error("Error expiring trials:", expiredError);
    } else {
      console.log(`Expired ${expiredTrials?.length || 0} trials`);
      
      // Remove pro role from expired trial users
      for (const trial of expiredTrials || []) {
        const { error: roleError } = await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", trial.user_id)
          .eq("role", "pro");
        
        if (roleError) {
          console.error(`Error removing pro role for user ${trial.user_id}:`, roleError);
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        reminders_sent: successful,
        reminders_failed: failed,
        trials_expired: expiredTrials?.length || 0,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  } catch (error: any) {
    console.error("Error in check-trial-expiration function:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
};

serve(handler);
