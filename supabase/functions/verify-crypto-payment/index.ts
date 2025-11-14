import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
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

    console.log('Payment verification initiated');

    // Get payment details
    const { data: payment, error: paymentError } = await supabaseClient
      .from('crypto_payments')
      .select('*, supported_cryptos(*)')
      .eq('id', paymentId)
      .eq('user_id', user.id)
      .single();

    if (paymentError || !payment) {
      console.error('Payment not found:', paymentError);
      return new Response(JSON.stringify({ error: 'Payment not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (payment.status === 'verified') {
      return new Response(JSON.stringify({ 
        success: true, 
        message: 'Payment already verified' 
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Increment verification attempts
    await supabaseClient
      .from('crypto_payments')
      .update({ 
        verification_attempts: payment.verification_attempts + 1,
        updated_at: new Date().toISOString()
      })
      .eq('id', paymentId);

    let verified = false;
    const blockchain = payment.supported_cryptos.blockchain.toLowerCase();

    // Verify transaction based on blockchain
    if (blockchain.includes('ethereum') || blockchain.includes('erc-20')) {
      verified = await verifyEthereumTransaction(
        payment.transaction_hash,
        payment.wallet_address,
        payment.amount_crypto
      );
    } else if (blockchain.includes('bitcoin')) {
      verified = await verifyBitcoinTransaction(
        payment.transaction_hash,
        payment.wallet_address,
        payment.amount_crypto
      );
    } else {
      // For other chains, manual verification required
      console.log(`Manual verification required for ${blockchain}`);
      verified = false;
    }

    if (verified) {
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days

      // Update payment status
      await supabaseClient
        .from('crypto_payments')
        .update({ 
          status: 'verified',
          verified_at: now,
          updated_at: now
        })
        .eq('id', paymentId);

      // Create or update subscription
      const { data: existingSub } = await supabaseClient
        .from('subscriptions')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (existingSub) {
        await supabaseClient
          .from('subscriptions')
          .update({
            status: 'active',
            plan: 'pro',
            started_at: now,
            expires_at: expiresAt,
            payment_id: paymentId,
            updated_at: now
          })
          .eq('user_id', user.id);
      } else {
        await supabaseClient
          .from('subscriptions')
          .insert({
            user_id: user.id,
            status: 'active',
            plan: 'pro',
            started_at: now,
            expires_at: expiresAt,
            payment_id: paymentId
          });
      }

      // Add PRO role
      const { data: existingRole } = await supabaseClient
        .from('user_roles')
        .select('*')
        .eq('user_id', user.id)
        .eq('role', 'pro')
        .single();

      if (!existingRole) {
        await supabaseClient
          .from('user_roles')
          .insert({
            user_id: user.id,
            role: 'pro'
          });
      }

      console.log('Payment verification successful, PRO access granted');

      return new Response(JSON.stringify({ 
        success: true,
        message: 'Payment verified! PRO access activated.',
        expiresAt
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } else {
      // Mark as failed if too many attempts
      if (payment.verification_attempts >= 3) {
        await supabaseClient
          .from('crypto_payments')
          .update({ 
            status: 'failed',
            updated_at: new Date().toISOString()
          })
          .eq('id', paymentId);

        return new Response(JSON.stringify({ 
          error: 'Transaction verification failed after multiple attempts. Please contact support.' 
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ 
        error: 'Transaction not found or pending confirmation. Please try again in a few minutes.' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

  } catch (error) {
    console.error('Error in verify-crypto-payment:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function verifyEthereumTransaction(
  txHash: string,
  expectedAddress: string,
  expectedAmount: number
): Promise<boolean> {
  try {
    // Use Etherscan API (free tier) - would need API key in production
    const etherscanKey = Deno.env.get('ETHERSCAN_API_KEY') || '';
    
    if (!etherscanKey) {
      console.log('Etherscan API key not set, skipping automatic verification');
      return false;
    }

    const response = await fetch(
      `https://api.etherscan.io/api?module=proxy&action=eth_getTransactionByHash&txhash=${txHash}&apikey=${etherscanKey}`
    );
    
    const data = await response.json();
    
    if (data.result && data.result.to) {
      const toAddress = data.result.to.toLowerCase();
      const amount = parseInt(data.result.value, 16) / 1e18; // Convert from Wei to ETH
      
      console.log('Ethereum transaction verified');
      
      return toAddress === expectedAddress.toLowerCase() && amount >= expectedAmount;
    }
    
    return false;
  } catch (error) {
    console.error('Ethereum verification error:', error);
    return false;
  }
}

async function verifyBitcoinTransaction(
  txHash: string,
  expectedAddress: string,
  expectedAmount: number
): Promise<boolean> {
  try {
    // Use BlockCypher API (free tier)
    const response = await fetch(
      `https://api.blockcypher.com/v1/btc/main/txs/${txHash}`
    );
    
    const data = await response.json();
    
    if (data.outputs) {
      for (const output of data.outputs) {
        if (output.addresses && output.addresses.includes(expectedAddress)) {
          const amount = output.value / 1e8; // Convert from Satoshis to BTC
          console.log('Bitcoin transaction verified');
          return amount >= expectedAmount;
        }
      }
    }
    
    return false;
  } catch (error) {
    console.error('Bitcoin verification error:', error);
    return false;
  }
}