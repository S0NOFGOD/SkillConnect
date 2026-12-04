"use strict";

const CLIENT_EMAIL_KEY="clientEmail";
const VERIFY_OTP_ENDPOINT="/api/client-email-otp/verify";
const RESEND_OTP_ENDPOINT="/api/client-email-otp/resend";

const clientEmailElement=document.getElementById("clientEmail");
const otpForm=document.getElementById("otpForm");
const otpInputs=[...document.querySelectorAll(".otp-input")];
const verifyButton=document.getElementById("verifyButton");
const resendOTP=document.getElementById("resendOTP");
const countdown=document.getElementById("countdown");
const notificationModal=document.getElementById("notificationModal");
const notificationIcon=document.getElementById("notificationIcon");
const notificationTitle=document.getElementById("notificationTitle");
const notificationMessage=document.getElementById("notificationMessage");
const notificationCloseButton=document.getElementById("notificationCloseButton");

const clientEmail=sessionStorage.getItem(CLIENT_EMAIL_KEY);

let notificationAction=null;
let countdownTimer=null;
let cooldownTimer=null;
let resendAvailable=false;
let currentLoadingAction=null;

/* MOBILE SIDEBAR */

const menuToggle=document.getElementById("menuToggle");
const sidebar=document.getElementById("mobileSidebar");
const sidebarOverlay=document.getElementById("sidebarOverlay");
const sidebarClose=document.getElementById("sidebarClose");

function openSidebar(){
    if(window.innerWidth>900)return;

    sidebar.classList.add("open");
    sidebarOverlay.classList.add("show");
    sidebar.setAttribute("aria-hidden","false");
    sidebar.removeAttribute("inert");
    menuToggle.setAttribute("aria-expanded","true");
    document.body.style.overflow="hidden";
}

function closeSidebar(){
    sidebar.classList.remove("open");
    sidebarOverlay.classList.remove("show");
    sidebar.setAttribute("aria-hidden","true");
    sidebar.setAttribute("inert","");
    menuToggle.setAttribute("aria-expanded","false");

    document.body.style.overflow=notificationModal.hidden?"":"hidden";
}

menuToggle.addEventListener("click",openSidebar);
sidebarClose.addEventListener("click",closeSidebar);
sidebarOverlay.addEventListener("click",closeSidebar);

sidebar.querySelectorAll("a").forEach(link=>{
    link.addEventListener("click",closeSidebar);
});

window.addEventListener("resize",()=>{
    if(window.innerWidth>900&&sidebar.classList.contains("open")){
        closeSidebar();
    }
});

document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&sidebar.classList.contains("open")){
        closeSidebar();
    }
});

function showNotification(title,message,type="success",action=null){
    notificationTitle.textContent=title;
    notificationMessage.textContent=message;
    notificationIcon.textContent=type==="success"?"✓":"!";
    notificationIcon.className=`notification-icon ${type}`;
    notificationAction=action;
    notificationModal.hidden=false;
}

function closeNotification(){
    notificationModal.hidden=true;

    const action=notificationAction;
    notificationAction=null;

    if(typeof action==="function")action();
}

notificationCloseButton.addEventListener("click",closeNotification);

notificationModal.addEventListener("click",event=>{
    if(event.target===notificationModal)closeNotification();
});

function initializeEmail(){
    if(!clientEmail){
        clientEmailElement.textContent="Email not found";

        showNotification(
            "Email Not Found",
            "We could not find your email address. Please return to client authentication and try again.",
            "error",
            ()=>window.location.href="../client-authentication/index.html"
        );

        return false;
    }

    clientEmailElement.textContent=clientEmail;
    return true;
}

otpInputs.forEach((input,index)=>{
    input.addEventListener("input",()=>{
        input.value=input.value.replace(/\D/g,"").slice(0,1);
        input.classList.remove("invalid");

        if(input.value&&index<otpInputs.length-1){
            otpInputs[index+1].focus();
        }
    });

    input.addEventListener("keydown",event=>{
        if(event.key==="Backspace"&&!input.value&&index>0){
            otpInputs[index-1].focus();
        }

        if(event.key==="ArrowLeft"&&index>0){
            otpInputs[index-1].focus();
        }

        if(event.key==="ArrowRight"&&index<otpInputs.length-1){
            otpInputs[index+1].focus();
        }
    });

    input.addEventListener("paste",event=>{
        event.preventDefault();

        const pasted=(event.clipboardData||window.clipboardData)
            .getData("text")
            .replace(/\D/g,"")
            .slice(0,6);

        pasted.split("").forEach((digit,i)=>{
            if(otpInputs[i])otpInputs[i].value=digit;
        });

        if(pasted.length){
            otpInputs[Math.min(pasted.length-1,5)].focus();
        }
    });
});

function getOTP(){
    return otpInputs.map(input=>input.value).join("");
}

function validateOTP(){
    const otp=getOTP();

    otpInputs.forEach(input=>input.classList.remove("invalid"));

    if(!/^\d{6}$/.test(otp)){
        otpInputs.forEach(input=>{
            if(!input.value)input.classList.add("invalid");
        });

        showNotification(
            "Invalid OTP",
            "Please enter the complete 6-digit verification code.",
            "error"
        );

        const firstEmpty=otpInputs.find(input=>!input.value);
        (firstEmpty||otpInputs[0]).focus();

        return null;
    }

    return otp;
}

function setVerifyLoading(loading){
    currentLoadingAction=loading?"verify":null;
    verifyButton.disabled=loading;

    if(loading){
        verifyButton.classList.add("loading");
        verifyButton.innerHTML=
            '<span class="loading-spinner"></span><span>Verifying...</span>';
    }else{
        verifyButton.classList.remove("loading");
        verifyButton.innerHTML=
            '<span class="btn-text">Verify OTP</span>';
    }
}

function setResendLoading(loading){
    currentLoadingAction=loading?"resend":null;
    resendOTP.classList.toggle("disabled",loading);
    resendOTP.setAttribute("aria-disabled",String(loading));
    resendOTP.textContent=loading?"Resending...":"Resend OTP";
}

async function getResponseData(response){
    try{
        return await response.json();
    }catch(error){
        return {};
    }
}

function getServerMessage(data,fallback){
    return data.message||data.error||data.msg||fallback;
}

function showCooldownNotification(until){
    if(cooldownTimer){
        clearInterval(cooldownTimer);
        cooldownTimer=null;
    }

    const cooldownUntil=new Date(until).getTime();

    if(!Number.isFinite(cooldownUntil)){
        showNotification(
            "Resend Limit Reached",
            "You have reached the maximum number of resend attempts. Please try again later.",
            "error"
        );
        return;
    }

    resendAvailable=false;
    resendOTP.classList.add("disabled");
    resendOTP.setAttribute("aria-disabled","true");

    const updateCountdown=()=>{
        const remaining=Math.max(
            0,
            Math.ceil((cooldownUntil-Date.now())/1000)
        );

        const hours=Math.floor(remaining/3600);
        const minutes=Math.floor((remaining%3600)/60);
        const seconds=remaining%60;

        if(remaining>0){
            notificationMessage.textContent=
                `You have reached the maximum number of resend attempts. try again in ${hours}h ${minutes}m ${seconds}s.`;
        }else{
            clearInterval(cooldownTimer);
            cooldownTimer=null;

            notificationMessage.textContent=
                "Your cooldown has ended. You can request a new OTP.";
        }
    };

    showNotification(
        "Resend Limit Reached",
        "",
        "error"
    );

    updateCountdown();
    cooldownTimer=setInterval(updateCountdown,1000);
}

otpForm.addEventListener("submit",async event=>{
    event.preventDefault();

    if(!clientEmail||currentLoadingAction)return;

    const otp=validateOTP();

    if(!otp)return;

    setVerifyLoading(true);

    try{
        const response=await fetch(
            API_ENDPOINT(VERIFY_OTP_ENDPOINT),
            {
                method:"POST",
                headers:{
                    "Content-Type":"application/json"
                },
                body:JSON.stringify({
                    email:clientEmail,
                    otp
                })
            }
        );

        const data=await getResponseData(response);

        if(!response.ok){
            const missingClient=response.status===404;

            showNotification(
                "Verification Failed",
                getServerMessage(
                    data,
                    "We could not verify your email. Please check your OTP and try again."
                ),
                "error",
                missingClient
                    ?()=>window.location.href="../client-authentication/index.html"
                    :null
            );

            return;
        }

        showNotification(
            "Email Verified",
            getServerMessage(
                data,
                "Your email has been successfully verified."
            ),
            "success",
            ()=>window.location.href="../client-create-profile/index.html"
        );

    }catch(error){
        console.error(
            "Client email OTP verification failed:",
            error
        );

        showNotification(
            "Connection Error",
            "Unable to connect to the server. Please try again.",
            "error"
        );

    }finally{
        setVerifyLoading(false);
    }
});

function startCountdown(seconds=60){
    if(countdownTimer){
        clearInterval(countdownTimer);
        countdownTimer=null;
    }

    let remaining=seconds;
    resendAvailable=false;

    resendOTP.classList.add("disabled");
    resendOTP.setAttribute("aria-disabled","true");

    countdown.textContent=`Resend available in ${remaining}s`;

    countdownTimer=setInterval(()=>{
        remaining--;

        if(remaining<=0){
            clearInterval(countdownTimer);
            countdownTimer=null;

            resendAvailable=true;
            resendOTP.classList.remove("disabled");
            resendOTP.setAttribute("aria-disabled","false");
            countdown.textContent="You can resend the OTP now.";

            return;
        }

        countdown.textContent=`Resend available in ${remaining}s`;
    },1000);
}

resendOTP.addEventListener("click",async event=>{
    event.preventDefault();

    if(
        !clientEmail||
        !resendAvailable||
        currentLoadingAction
    )return;

    setResendLoading(true);

    try{
        const response=await fetch(
            API_ENDPOINT(RESEND_OTP_ENDPOINT),
            {
                method:"POST",
                headers:{
                    "Content-Type":"application/json"
                },
                body:JSON.stringify({
                    email:clientEmail
                })
            }
        );

        const data=await getResponseData(response);

        if(!response.ok){
            if(response.status===429&&data.coolDownUntil){
                showCooldownNotification(data.coolDownUntil);
                return;
            }

            const missingClient=response.status===404;

            showNotification(
                "Resend Failed",
                getServerMessage(
                    data,
                    "We could not resend the verification code. Please try again."
                ),
                "error",
                missingClient
                    ?()=>window.location.href="../client-authentication/index.html"
                    :null
            );

            return;
        }

        startCountdown(60);

        showNotification(
            "OTP Sent",
            getServerMessage(
                data,
                "A new verification code has been sent to your email."
            ),
            "success"
        );

    }catch(error){
        console.error(
            "Client email OTP resend failed:",
            error
        );

        showNotification(
            "Connection Error",
            "Unable to connect to the server. Please try again.",
            "error"
        );

    }finally{
        setResendLoading(false);
    }
});

if(initializeEmail()){
    startCountdown(60);
}