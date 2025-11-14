import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const authHeader = req.headers.get('Authorization')!;
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(token);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { paymentId } = await req.json();

    // Get payment details with crypto info
    const { data: payment, error: paymentError } = await supabaseClient
      .from('crypto_payments')
      .select(`
        *,
        supported_cryptos (symbol, name, blockchain),
        profiles!crypto_payments_user_id_fkey (full_name, email)
      `)
      .eq('id', paymentId)
      .single();

    if (paymentError || !payment) {
      console.error('Payment not found:', paymentError);
      return new Response(JSON.stringify({ error: 'Payment not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get admin emails
    const { data: adminRoles } = await supabaseClient
      .from('user_roles')
      .select('user_id')
      .eq('role', 'admin');

    if (adminRoles && adminRoles.length > 0) {
      const adminIds = adminRoles.map(r => r.user_id);
      const { data: adminProfiles } = await supabaseClient
        .from('profiles')
        .select('email')
        .in('id', adminIds);

      const adminEmails = adminProfiles?.map(p => p.email).filter(Boolean) || [];

      if (adminEmails.length > 0) {
        const resendApiKey = Deno.env.get('RESEND_API_KEY');
        
        if (resendApiKey) {
          // Send notification to admins using Resend API
          const emailResponse = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: 'Trading App <onboarding@resend.dev>',
              to: adminEmails,
              subject: `New Crypto Payment Submission - ${payment.supported_cryptos.symbol}`,
              html: `
                <h2>New Crypto Payment Pending Verification</h2>
                <p>A user has submitted a crypto payment that requires verification.</p>
                
                <h3>Payment Details:</h3>
                <ul>
                  <li><strong>User:</strong> ${payment.profiles?.full_name || 'Unknown'} (${payment.profiles?.email || 'No email'})</li>
                  <li><strong>Cryptocurrency:</strong> ${payment.supported_cryptos.name} (${payment.supported_cryptos.symbol})</li>
                  <li><strong>Blockchain:</strong> ${payment.supported_cryptos.blockchain}</li>
                  <li><strong>Amount:</strong> ${payment.amount_crypto} ${payment.supported_cryptos.symbol} ($${payment.amount_usd} USD)</li>
                  <li><strong>Transaction Hash:</strong> <code>${payment.transaction_hash}</code></li>
                  <li><strong>Wallet Address:</strong> <code>${payment.wallet_address}</code></li>
                  <li><strong>Submitted:</strong> ${new Date(payment.created_at).toLocaleString()}</li>
                  <li><strong>Status:</strong> ${payment.status}</li>
                </ul>
                
                <p><strong>Action Required:</strong> Please verify this transaction on the blockchain and activate the user's PRO subscription if valid.</p>
                
                <p style="margin-top: 20px; padding: 10px; background-color: #f0f0f0; border-left: 4px solid #3b82f6;">
                  <strong>Note:</strong> Automatic verification may be pending. Check the admin panel for the current status.
                </p>
              `,
            }),
          });

          if (emailResponse.ok) {
            console.log('Admin notification sent successfully');
          } else {
            const errorText = await emailResponse.text();
            console.error('Failed to send email:', errorText);
          }
        } else {
          console.log('RESEND_API_KEY not configured, skipping email notification');
        }
      }
    }

    return new Response(JSON.stringify({ 
      success: true,
      message: 'Admin notified'
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in notify-payment-submission:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
