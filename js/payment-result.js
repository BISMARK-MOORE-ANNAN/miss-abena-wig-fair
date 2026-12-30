(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const reference = params.get('reference') || params.get('trxref') || '';
  const title = document.getElementById('payment-title');
  const message = document.getElementById('payment-message');
  const referenceText = document.getElementById('payment-reference');
  const retry = document.getElementById('payment-retry');

  referenceText.textContent = reference ? 'Payment reference: ' + reference : '';

  async function checkPayment() {
    if (!reference) {
      title.textContent = 'Payment reference missing';
      message.textContent = 'We could not find a payment reference in this return link. Please contact Miss Abena before paying again.';
      return;
    }
    retry.hidden = true;
    title.textContent = 'Checking your payment…';
    message.textContent = 'Please wait while Paystack confirms your payment.';
    try {
      const response = await fetch('api/payments/verify?reference=' + encodeURIComponent(reference));
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'We could not check this payment right now.');
      if (result.status === 'paid') {
        title.textContent = 'Thank you for your order';
        message.textContent = 'Your payment is confirmed. Your receipt will be sent through the channels you selected. Miss Abena will confirm the delivery fee and estimated timing with you separately.';
      } else if (result.status === 'payment_failed') {
        title.textContent = 'Payment was not completed';
        message.textContent = 'Paystack did not confirm a successful payment. Please contact Miss Abena if money was deducted before trying again.';
      } else {
        title.textContent = 'Payment is still processing';
        message.textContent = 'Paystack has not confirmed the payment yet. You can check again shortly; please do not pay twice.';
        retry.hidden = false;
      }
    } catch (error) {
      title.textContent = 'We could not confirm the payment yet';
      message.textContent = error.message + ' Please check again shortly and do not pay twice.';
      retry.hidden = false;
    }
  }

  retry.addEventListener('click', checkPayment);
  checkPayment();
})();
